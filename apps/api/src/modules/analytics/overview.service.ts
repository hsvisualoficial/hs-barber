/** Resumo do Dashboard: números do período escolhido, sempre em horário de Brasília. */
import { prisma } from '../../config';
import { appointmentScope } from '../../common/tenant';
import { WALKIN_NAME, WALKIN_PHONE } from '../../common/walkin';
import { at, dateOf, timeOf } from '../agenda/agenda.time';

const DAY = 86400_000;
/** Sem visita há tantos dias: cliente sumido. */
const MISSING_AFTER = 45;

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY);

interface Row {
  startTime: Date;
  status: string;
  price: unknown;
  serviceId: string;
  extraServiceIds?: string[];
  professionalId: string;
  service: { name: string; price: unknown };
}

const value = (a: Row) => Number(a.price ?? a.service.price);
const cents = (n: number) => Math.round(n * 100) / 100;

function totals(rows: Row[]) {
  const done = rows.filter((a) => a.status === 'COMPLETED');
  const revenue = cents(done.reduce((sum, a) => sum + value(a), 0));
  return { revenue, appointments: done.length, averageTicket: done.length ? cents(revenue / done.length) : 0 };
}

/** Até um mês mostra dia a dia; até três meses, por semana; acima disso, por mês. */
export function series(from: string, to: string, rows: Row[]) {
  const days = daysBetween(from, to) + 1;
  const step = days <= 31 ? 'day' : days <= 92 ? 'week' : 'month';
  const key = (date: string) =>
    step === 'day'
      ? date
      : step === 'week'
        ? addDays(from, Math.floor(daysBetween(from, date) / 7) * 7)
        : date.slice(0, 7);
  const sums = new Map<string, number>();
  for (let d = from; d <= to; d = addDays(d, 1)) sums.set(key(d), 0);
  for (const a of rows) {
    if (a.status !== 'COMPLETED') continue;
    const k = key(dateOf(a.startTime));
    if (sums.has(k)) sums.set(k, sums.get(k)! + value(a));
  }
  return { step, points: [...sums].map(([date, total]) => ({ date, total: cents(total) })) };
}

class OverviewService {
  async get(businessId: string, from: string, to: string, today = dateOf(new Date()), owner = true) {
    const scope = appointmentScope(businessId);
    const length = daysBetween(from, to) + 1;
    const previousFrom = addDays(from, -length);
    const monthStart = `${today.slice(0, 7)}-01`;
    const nextMonth = `${addDays(monthStart, 32).slice(0, 7)}-01`;
    const weekStart = addDays(today, -((new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7));
    const between = (start: string, end: string) => ({
      gte: at(start, '00:00'),
      lt: at(end, '00:00'),
    });
    const include = {
      service: { select: { name: true, price: true } },
      professional: { select: { name: true } },
      client: { select: { name: true, phone: true } },
    };
    const clientScope = { businessId, phone: { not: WALKIN_PHONE } };

    const [period, month, todayRows, history, services, members, clients] = await Promise.all([
      prisma.appointment.findMany({
        where: { ...scope, startTime: between(previousFrom, addDays(to, 1)) },
        include,
      }),
      prisma.appointment.findMany({ where: { ...scope, startTime: between(monthStart, nextMonth) }, include }),
      prisma.appointment.findMany({
        where: { ...scope, startTime: between(today, addDays(today, 1)) },
        include,
        orderBy: { startTime: 'asc' },
      }),
      // Último ano e o que está marcado para frente: base de quem precisa ser chamado.
      prisma.appointment.findMany({
        where: {
          ...scope,
          status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
          startTime: { gte: at(addDays(today, -365), '00:00') },
        },
        select: {
          clientId: true,
          startTime: true,
          status: true,
          service: { select: { name: true, returnDays: true } },
        },
        orderBy: { startTime: 'asc' },
      }),
      prisma.service.findMany({ where: { businessId }, select: { id: true, name: true, price: true } }),
      prisma.user.findMany({
        where: { businessId, role: { in: ['OWNER', 'ADMIN', 'PROFESSIONAL'] } },
        select: { id: true, name: true, isActive: true },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.client.findMany({
        where: clientScope,
        select: { id: true, name: true, phone: true, birthDate: true, blocked: true, createdAt: true },
      }),
    ]);

    const start = at(from, '00:00');
    const current = period.filter((a) => a.startTime >= start);
    const before = period.filter((a) => a.startTime < start);
    const newBetween = (a: string, b: string) =>
      clients.filter((c) => {
        const d = dateOf(c.createdAt);
        return d >= a && d <= b;
      }).length;

    // Um horário pode ter vários serviços: o valor é dividido pelo preço de tabela de cada um.
    const catalog = new Map(services.map((s) => [s.id, s]));
    const byService = new Map<string, { id: string; name: string; count: number; revenue: number }>();
    const byMember = new Map<string, { count: number; revenue: number }>();
    for (const a of current) {
      if (a.status !== 'COMPLETED') continue;
      const member = byMember.get(a.professionalId) ?? { count: 0, revenue: 0 };
      byMember.set(a.professionalId, { count: member.count + 1, revenue: member.revenue + value(a) });
      const ids = [a.serviceId, ...(a.extraServiceIds ?? [])];
      const table = ids.map((id) => Number(catalog.get(id)?.price ?? 0));
      const sum = table.reduce((x, y) => x + y, 0);
      ids.forEach((id, i) => {
        const item = byService.get(id) ?? {
          id,
          name: catalog.get(id)?.name ?? a.service.name,
          count: 0,
          revenue: 0,
        };
        item.count += 1;
        item.revenue += value(a) * (sum ? table[i] / sum : 1 / ids.length);
        byService.set(id, item);
      });
    }

    const done = totals(month).revenue;
    const booked = cents(
      month
        .filter((a) => (a.status === 'PENDING' || a.status === 'CONFIRMED') && a.startTime >= at(today, '00:00'))
        .reduce((sum, a) => sum + value(a), 0),
    );

    return {
      from,
      to,
      today,
      totals: { ...totals(current), newClients: newBetween(from, to), newThisWeek: newBetween(weekStart, today) },
      previous: { ...totals(before), newClients: newBetween(previousFrom, addDays(from, -1)) },
      agenda: todayRows
        .filter((a) => a.status !== 'CANCELLED')
        .map((a) => ({
          id: a.id,
          time: timeOf(a.startTime),
          client: a.client.phone === WALKIN_PHONE ? (a.walkInName ?? WALKIN_NAME) : a.client.name,
          services: [a.serviceId, ...(a.extraServiceIds ?? [])]
            .map((id) => catalog.get(id)?.name ?? a.service.name)
            .join(' + '),
          professional: a.professional.name,
          status: a.status,
        })),
      toCall: this.toCall(clients, history, today),
      chart: series(from, to, current),
      forecast: { done, booked, total: cents(done + booked) },
      services: [...byService.values()]
        .map((s) => ({ ...s, revenue: cents(s.revenue), color: services.findIndex((x) => x.id === s.id) }))
        .sort((x, y) => y.count - x.count || y.revenue - x.revenue)
        .slice(0, 5),
      team: members
        .map((m, color) => {
          const t = byMember.get(m.id);
          return { id: m.id, name: m.name, color, count: t?.count ?? 0, revenue: cents(t?.revenue ?? 0), isActive: m.isActive };
        })
        .filter((m) => m.count > 0)
        .sort((x, y) => y.revenue - x.revenue),
      // Primeiros passos são tarefas de quem cuida do estabelecimento.
      steps: owner ? await this.steps(businessId, services.length, members.filter((m) => m.isActive).length) : null,
    };
  }

  /** Aniversário hoje, hora de voltar ou sumido. Quem já tem horário marcado fica de fora. */
  private toCall(
    clients: { id: string; name: string; phone: string; birthDate: Date | null; blocked: boolean }[],
    history: {
      clientId: string;
      startTime: Date;
      status: string;
      service: { name: string; returnDays: number | null };
    }[],
    today: string,
  ) {
    const last = new Map<string, (typeof history)[number]>();
    const booked = new Set<string>();
    for (const a of history) {
      if (dateOf(a.startTime) >= today && a.status !== 'COMPLETED') booked.add(a.clientId);
      else if (a.status === 'COMPLETED') last.set(a.clientId, a);
    }
    const found: { id: string; name: string; phone: string; order: number; reason: string; days: number }[] = [];
    for (const c of clients) {
      if (c.blocked || booked.has(c.id)) continue;
      const item = { id: c.id, name: c.name, phone: c.phone };
      const visit = last.get(c.id);
      const days = visit ? daysBetween(dateOf(visit.startTime), today) : 0;
      const returnDays = visit?.service.returnDays;
      if (c.birthDate && c.birthDate.toISOString().slice(5, 10) === today.slice(5)) {
        found.push({ ...item, order: 0, days, reason: 'Faz aniversário hoje' });
      } else if (returnDays && days >= returnDays && days < Math.max(MISSING_AFTER, returnDays + 15)) {
        const what = visit!.service.name.toLowerCase();
        found.push({ ...item, order: 1, days, reason: `Hora de voltar: ${what} há ${days} dias` });
      } else if (visit && days >= Math.max(MISSING_AFTER, (returnDays ?? 0) + 15)) {
        found.push({ ...item, order: 2, days, reason: `Sumido há ${days} dias` });
      }
    }
    found.sort((a, b) => a.order - b.order || a.days - b.days);
    return { total: found.length, list: found.slice(0, 4).map(({ order, days, ...c }) => c) };
  }

  private async steps(businessId: string, services: number, members: number) {
    const [business, hours, appointments] = await Promise.all([
      prisma.business.findUnique({
        where: { id: businessId },
        select: { address: true, whatsappConnected: true },
      }),
      prisma.workingHours.count({ where: { businessId } }),
      prisma.appointment.count({ where: appointmentScope(businessId) }),
    ]);
    return {
      business: Boolean(business?.address) || hours > 0,
      services: services > 0,
      team: members > 1,
      appointment: appointments > 0,
      whatsapp: Boolean(business?.whatsappConnected),
    };
  }
}

export const overviewService = new OverviewService();
