/**
 * Decide quais mensagens precisam existir na fila, olhando a agenda como ela está agora.
 * Assim vale para qualquer caminho que marque, mude ou cancele um horário.
 */
import { prisma } from '../../config';
import { appointmentScope } from '../../common/tenant';
import { WALKIN_PHONE } from '../../common/walkin';
import { at, dateOf, timeOf } from '../agenda/agenda.time';
import { templatesOf, Template, Kind } from './templates';

/** Hora do dia em que o aviso de retorno sai. */
export const RETURN_AT = '10:00';

export const returnKey = (comandaId: string, returnAt: Date) => `return:${comandaId}:${returnAt.getTime()}`;

/** O retorno só vale se a conta continua paga com a mesma data e o cliente ainda não marcou outro horário. */
export async function validReturns(businessId: string, comandaIds: string[]) {
  const comandas = comandaIds.length
    ? await prisma.comanda.findMany({
        where: { businessId, id: { in: comandaIds }, status: 'PAID', returnAt: { not: null } },
        select: { id: true, clientId: true, appointmentId: true, paidAt: true, returnAt: true },
      })
    : [];
  const booked = comandas.length
    ? await prisma.appointment.findMany({
        where: {
          ...appointmentScope(businessId),
          clientId: { in: [...new Set(comandas.map((c) => c.clientId))] },
          status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
        },
        select: { id: true, clientId: true, startTime: true },
      })
    : [];
  return comandas.filter(
    (c) => !booked.some((a) => a.clientId === c.clientId && a.id !== c.appointmentId && a.startTime > (c.paidAt ?? new Date(0)))
  );
}

const MIN = 60_000;
const HORIZON = 8 * 24 * 60 * MIN;
/** Quanto uma mensagem pode atrasar e ainda fazer sentido. */
export const LATE = 120 * MIN;

/** Avisos à equipe: contam algo que aconteceu, qualquer que seja a situação depois. */
const TEAM: Kind[] = ['owner', 'staff'];

export const thanksKey = (comandaId: string, paidAt: Date) => `thanks:${comandaId}:${paidAt.getTime()}`;

/** Agradecimento só vale enquanto a conta segue paga, com o mesmo pagamento. */
export async function validThanks(businessId: string, comandaIds: string[]) {
  return comandaIds.length
    ? prisma.comanda.findMany({
        where: { businessId, id: { in: comandaIds }, status: 'PAID', paidAt: { not: null } },
        select: { id: true, clientId: true, paidAt: true },
      })
    : [];
}

/** Mensagem de agradecimento não sai de madrugada nem à noite: vai para as 9h seguintes. */
export function daytime(d: Date): Date {
  const hour = Number(timeOf(d).slice(0, 2));
  if (hour >= 8 && hour < 20) return d;
  return at(hour < 8 ? dateOf(d) : dateOf(new Date(d.getTime() + 24 * 60 * MIN)), '09:00');
}

export const keyOf = (kind: Kind, appointmentId: string, start: Date) => `${kind}:${appointmentId}:${start.getTime()}`;

interface Booked {
  id: string;
  clientId: string;
  status: string;
  startTime: Date;
  createdAt: Date;
}

/** A hora de sair de cada aviso deste horário, ou nada se ele não se aplica. */
export function dueFor(
  a: Booked,
  templates: Record<Kind, Template>,
  connectedAt: Date,
  now: Date
): Array<{ kind: Kind; scheduledFor: Date }> {
  const due: Array<{ kind: Kind; scheduledFor: Date }> = [];
  const start = a.startTime.getTime();
  const created = a.createdAt.getTime();
  if (start <= now.getTime()) return due;

  const booking = templates.booking;
  const since = Math.max(connectedAt.getTime(), booking.activeSince?.getTime() ?? 0, now.getTime() - LATE);
  if (booking.active && created >= since) due.push({ kind: 'booking', scheduledFor: a.createdAt });

  // Quem marcou em cima da hora já sabe do horário: não recebe aviso repetido.
  const before = (kind: 'confirm' | 'reminder', gap: number) => {
    const t = templates[kind];
    const when = start - (t.offsetMinutes ?? 0) * MIN;
    if (t.active && when > created + gap && when > now.getTime() - 30 * MIN) {
      due.push({ kind, scheduledFor: new Date(when) });
    }
  };
  if (a.status === 'PENDING') before('confirm', 60 * MIN);
  before('reminder', 10 * MIN);
  return due;
}

export async function plan(businessId: string, connectedAt: Date, now = new Date()): Promise<void> {
  const templates = await templatesOf(businessId);
  const open = ['PENDING', 'CONFIRMED'] as const;

  // 1. Tira da fila o que deixou de valer: horário cancelado, remarcado ou mensagem desligada.
  const pending = await prisma.outboxMessage.findMany({ where: { businessId, status: 'PENDING' } });
  const ids = pending.flatMap((m) => (m.appointmentId ? [m.appointmentId] : []));
  const current = ids.length
    ? await prisma.appointment.findMany({
        where: { ...appointmentScope(businessId), id: { in: ids } },
        select: { id: true, status: true, startTime: true },
      })
    : [];
  const returnIds = pending.filter((m) => m.kind === 'return').map((m) => m.dedupeKey.split(':')[1]);
  const stillReturns = new Set((await validReturns(businessId, returnIds)).map((c) => returnKey(c.id, c.returnAt!)));
  const thanksIds = pending.filter((m) => m.kind === 'thanks').map((m) => m.dedupeKey.split(':')[1]);
  const stillThanks = new Set((await validThanks(businessId, thanksIds)).map((c) => thanksKey(c.id, c.paidAt!)));
  const stale = pending.filter((m) => {
    if (m.kind === 'receipt') return false; // recibo já nasce pronto, com o texto
    if (m.kind === 'thanks') return !templates.thanks.active || !stillThanks.has(m.dedupeKey);
    if (m.kind === 'return') return !templates.return.active || !stillReturns.has(m.dedupeKey);
    const kind = m.kind as Kind;
    if (!templates[kind]?.active) return true;
    if (!m.appointmentId) return false;
    const a = current.find((c) => c.id === m.appointmentId);
    // Os avisos de mudança levam um número a mais no fim da chave.
    if (!a || !m.dedupeKey.startsWith(keyOf(kind, a.id, a.startTime))) return true;
    if (TEAM.includes(kind)) return false;
    // O aviso de cancelamento só vale enquanto o horário segue cancelado.
    if (kind === 'cancelled') return a.status !== 'CANCELLED';
    if (!(open as readonly string[]).includes(a.status)) return true;
    return kind === 'confirm' && a.status !== 'PENDING';
  });
  if (stale.length) {
    await prisma.outboxMessage.deleteMany({ where: { businessId, id: { in: stale.map((m) => m.id) } } });
  }

  // 2. Coloca o que falta. A chave única impede repetir, inclusive o que foi marcado para não enviar.
  const appointments = await prisma.appointment.findMany({
    where: {
      ...appointmentScope(businessId),
      status: { in: [...open] },
      startTime: { gt: now, lte: new Date(now.getTime() + HORIZON) },
      walkInName: null,
    },
    select: {
      id: true, clientId: true, status: true, startTime: true, createdAt: true,
      client: { select: { phone: true, blocked: true } },
    },
  });
  // Quem já vai receber o aviso de remarcação não precisa de outra "reserva feita".
  const moved = new Set(
    (
      await prisma.outboxMessage.findMany({
        where: { businessId, kind: 'rescheduled', appointmentId: { in: appointments.map((a) => a.id) } },
        select: { appointmentId: true },
      })
    ).map((m) => m.appointmentId)
  );
  const rows = appointments
    .filter((a) => a.client.phone !== WALKIN_PHONE && !a.client.blocked)
    .flatMap((a) =>
      dueFor(a, templates, connectedAt, now)
        .filter((d) => d.kind !== 'booking' || !moved.has(a.id))
        .map((d) => ({
        businessId,
        clientId: a.clientId,
        appointmentId: a.id,
        kind: d.kind,
        dedupeKey: keyOf(d.kind, a.id, a.startTime),
        scheduledFor: d.scheduledFor,
      }))
    );

  // 3. Aniversariantes do dia, às 9h de Brasília.
  const today = dateOf(now);
  if (templates.birthday.active && now < at(today, '20:00')) {
    const clients = await prisma.client.findMany({
      where: { businessId, birthDate: { not: null }, blocked: false, phone: { not: WALKIN_PHONE } },
      select: { id: true, birthDate: true },
    });
    const leap = new Date(Date.UTC(Number(today.slice(0, 4)), 1, 29)).getUTCMonth() === 1;
    for (const c of clients) {
      let day = c.birthDate!.toISOString().slice(5, 10);
      if (day === '02-29' && !leap) day = '02-28';
      if (day !== today.slice(5)) continue;
      rows.push({
        businessId,
        clientId: c.id,
        appointmentId: null as unknown as string,
        kind: 'birthday',
        dedupeKey: `birthday:${c.id}:${today.slice(0, 4)}`,
        scheduledFor: at(today, '09:00'),
      });
    }
  }

  // 4. Retorno do cliente: no dia combinado ao receber, às 10h de Brasília.
  if (templates['return'].active) {
    const since = Math.max(connectedAt.getTime(), templates['return'].activeSince?.getTime() ?? 0, now.getTime() - LATE);
    const paid = await prisma.comanda.findMany({
      where: {
        businessId,
        status: 'PAID',
        returnAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * MIN), lte: new Date(now.getTime() + 3 * 24 * 60 * MIN) },
      },
      select: { id: true },
    });
    for (const c of await validReturns(businessId, paid.map((p) => p.id))) {
      const scheduledFor = at(dateOf(c.returnAt!), RETURN_AT);
      if (scheduledFor.getTime() < since || scheduledFor.getTime() > now.getTime() + 24 * 60 * MIN) continue;
      if (c.paidAt && scheduledFor <= c.paidAt) continue;
      const client = await prisma.client.findFirst({ where: { id: c.clientId, businessId }, select: { phone: true, blocked: true } });
      if (!client || client.blocked || client.phone === WALKIN_PHONE) continue;
      rows.push({
        businessId,
        clientId: c.clientId,
        appointmentId: null as unknown as string,
        kind: 'return',
        dedupeKey: returnKey(c.id, c.returnAt!),
        scheduledFor,
      });
    }
  }

  // 5. Pós-atendimento: algum tempo depois de pagar, dentro do horário de falar com cliente.
  if (templates.thanks.active) {
    const since = Math.max(connectedAt.getTime(), templates.thanks.activeSince?.getTime() ?? 0, now.getTime() - LATE);
    const wait = (templates.thanks.offsetMinutes ?? 180) * MIN;
    const recent = await prisma.comanda.findMany({
      where: { businessId, status: 'PAID', paidAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * MIN - wait) } },
      select: { id: true },
    });
    for (const c of await validThanks(businessId, recent.map((r) => r.id))) {
      const scheduledFor = daytime(new Date(c.paidAt!.getTime() + wait));
      if (scheduledFor.getTime() < since || scheduledFor.getTime() > now.getTime() + 24 * 60 * MIN) continue;
      const client = await prisma.client.findFirst({ where: { id: c.clientId, businessId }, select: { phone: true, blocked: true } });
      if (!client || client.blocked || client.phone === WALKIN_PHONE) continue;
      rows.push({
        businessId,
        clientId: c.clientId,
        appointmentId: null as unknown as string,
        kind: 'thanks',
        dedupeKey: thanksKey(c.id, c.paidAt!),
        scheduledFor,
      });
    }
  }

  if (rows.length) await prisma.outboxMessage.createMany({ data: rows, skipDuplicates: true });
}
