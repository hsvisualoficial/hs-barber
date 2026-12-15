import { Prisma, AppointmentStatus } from '@prisma/client';
import { prisma, logger } from '../../config';
import { AppError } from '../../common/errors';
import { assertNotBlocked } from '../../common/blocked';
import { appointmentScope, requireClient, requireProfessional } from '../../common/tenant';
import { WALKIN_NAME, WALKIN_PHONE } from '../../common/walkin';
import { clientsService } from '../clients/clients.service';
import { at, clock, dateOf, Day, minutes, timeOf, weekday } from './agenda.time';
import { notifyChange } from '../messages/notify';

type Tx = Prisma.TransactionClient;

export interface AppointmentInput {
  clientId?: string | null;
  walkInName?: string | null;
  professionalId: string;
  serviceIds: string[];
  date: string;
  time: string;
  notes?: string;
}

export interface BlockInput {
  professionalId: string | null;
  date: string;
  startTime: string;
  endTime: string;
  reason: string;
  weekly: boolean;
}

const WEEK: Day[] = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'];

export interface HoursInput {
  week: { day: Day; open: boolean; startTime: string; endTime: string }[];
  breakStart: string | null;
  breakEnd: string | null;
}

const DEFAULT_HOURS: HoursInput = {
  week: WEEK.map((day) => ({ day, open: day !== 'SUNDAY', startTime: '09:00', endTime: '18:00' })),
  breakStart: '12:00',
  breakEnd: '13:00',
};

/** Ocupam a cadeira: cancelado e falta liberam o horário. */
const BUSY: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'COMPLETED'];
const MEMBER_ROLES = ['OWNER', 'ADMIN', 'PROFESSIONAL'] as const;
const STEP = 30;

interface Span {
  start: number;
  end: number;
  label: string;
}

class AgendaService {
  async getHours(businessId: string): Promise<HoursInput & { saved: boolean }> {
    const rows = await prisma.workingHours.findMany({ where: { businessId, professionalId: null } });
    if (!rows.length) return { ...DEFAULT_HOURS, saved: false };
    const sample = rows.find((r) => r.isActive) ?? rows[0];
    return {
      week: DEFAULT_HOURS.week.map((base) => {
        const row = rows.find((r) => r.dayOfWeek === base.day);
        return row
          ? { day: base.day, open: row.isActive, startTime: row.startTime, endTime: row.endTime }
          : { ...base, open: false };
      }),
      breakStart: sample.breakStart ?? null,
      breakEnd: sample.breakEnd ?? null,
      saved: true,
    };
  }

  /** Vale para o estabelecimento e é copiado para cada profissional. */
  async setHours(businessId: string, data: HoursInput) {
    const members = await prisma.user.findMany({
      where: { businessId, role: { in: [...MEMBER_ROLES] } },
      select: { id: true },
    });
    const rows = [null, ...members.map((m) => m.id)].flatMap((professionalId) =>
      data.week.map((d) => ({
        businessId,
        professionalId,
        dayOfWeek: d.day,
        startTime: d.startTime,
        endTime: d.endTime,
        breakStart: data.breakStart,
        breakEnd: data.breakEnd,
        isActive: d.open,
      }))
    );
    await prisma.$transaction(async (tx) => {
      await tx.workingHours.deleteMany({ where: { businessId } });
      await tx.workingHours.createMany({ data: rows });
    });
    return this.getHours(businessId);
  }

  private async dayHours(businessId: string, date: string) {
    const { week, breakStart, breakEnd } = await this.getHours(businessId);
    const today = week.find((d) => d.day === weekday(date))!;
    return {
      open: today.open,
      openDays: week.filter((d) => d.open).map((d) => d.day),
      startTime: today.startTime,
      endTime: today.endTime,
      breakStart,
      breakEnd,
    };
  }

  private async blocksOn(db: Tx, businessId: string, date: string) {
    const rows = await db.timeBlock.findMany({
      where: { businessId, OR: [{ date }, { weekly: true, date: { lte: date } }] },
      orderBy: { startTime: 'asc' },
    });
    return rows.filter((b) => b.date === date || weekday(b.date) === weekday(date));
  }

  private appointmentsOn(db: Tx, businessId: string, date: string) {
    const from = at(date, '00:00');
    return db.appointment.findMany({
      where: {
        ...appointmentScope(businessId),
        startTime: { gte: from, lt: new Date(from.getTime() + 86400_000) },
        status: { not: 'CANCELLED' },
      },
      include: {
        client: {
          select: { id: true, name: true, phone: true, totalAppointments: true, lastVisitAt: true },
        },
        service: { select: { id: true, name: true, price: true } },
      },
      orderBy: { startTime: 'asc' },
    });
  }

  /** Colaborador só mexe na própria agenda. */
  private own(professionalId: string | undefined, only?: string) {
    if (only && professionalId && professionalId !== only) {
      throw new AppError('Você só mexe na sua própria agenda', 403);
    }
  }

  /** Tudo o que a tela precisa para mostrar um dia. `only` limita a um profissional. */
  async day(businessId: string, date: string, only?: string) {
    const [hours, members, services, appointments, blocks] = await Promise.all([
      this.dayHours(businessId, date),
      prisma.user.findMany({
        where: { businessId, role: { in: [...MEMBER_ROLES] }, ...(only && { id: only }) },
        select: {
          id: true,
          name: true,
          isActive: true,
          photo: { select: { data: true } },
          services: { where: { service: { businessId } }, select: { serviceId: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.service.findMany({ where: { businessId }, orderBy: { name: 'asc' } }),
      this.appointmentsOn(prisma, businessId, date),
      this.blocksOn(prisma, businessId, date),
    ]);
    const mine = only ? appointments.filter((a) => a.professionalId === only) : appointments;
    const names = new Map(services.map((s) => [s.id, s.name]));
    const busy = new Set(mine.map((a) => a.professionalId));

    return {
      date,
      hours,
      // Quem está inativo só aparece se ainda tiver horário marcado no dia.
      professionals: members
        .filter((m) => m.isActive || busy.has(m.id))
        .map((m) => ({
          id: m.id,
          name: m.name,
          active: m.isActive,
          photo: m.photo?.data ?? null,
          serviceIds: (m.services ?? []).map((s) => s.serviceId),
        })),
      services: services.map((s) => ({
        id: s.id,
        name: s.name,
        duration: s.duration,
        price: Number(s.price),
        returnDays: s.returnDays ?? null,
        active: s.isActive,
      })),
      appointments: mine.map((a) => {
        const serviceIds = [a.serviceId, ...(a.extraServiceIds ?? [])];
        const walkIn = a.client.phone === WALKIN_PHONE;
        return {
          id: a.id,
          professionalId: a.professionalId,
          time: timeOf(a.startTime),
          end: timeOf(a.endTime),
          status: a.status,
          notes: a.notes ?? '',
          price: Number(a.price ?? a.service.price),
          serviceIds,
          services: serviceIds.map((id) => names.get(id)).filter(Boolean),
          walkIn,
          client: walkIn
            ? { id: a.client.id, name: a.walkInName || WALKIN_NAME, phone: null, visits: 0, lastVisit: null }
            : {
                id: a.client.id,
                name: a.client.name,
                phone: a.client.phone,
                visits: a.client.totalAppointments ?? 0,
                lastVisit: a.client.lastVisitAt ? dateOf(a.client.lastVisitAt) : null,
              },
        };
      }),
      blocks: blocks.filter((b) => !only || !b.professionalId || b.professionalId === only).map((b) => ({
        id: b.id,
        professionalId: b.professionalId,
        time: b.startTime,
        end: b.endTime,
        reason: b.reason,
        weekly: b.weekly,
      })),
    };
  }

  /** O que já ocupa o dia de um profissional: almoço, bloqueios e clientes. */
  private async spans(db: Tx, businessId: string, professionalId: string, date: string, ignoreId?: string) {
    const [hours, blocks, appointments] = await Promise.all([
      this.dayHours(businessId, date),
      this.blocksOn(db, businessId, date),
      this.appointmentsOn(db, businessId, date),
    ]);
    const spans: Span[] = [];
    if (hours.breakStart && hours.breakEnd) {
      spans.push({ start: minutes(hours.breakStart), end: minutes(hours.breakEnd), label: 'o almoço' });
    }
    for (const b of blocks) {
      if (b.professionalId && b.professionalId !== professionalId) continue;
      spans.push({ start: minutes(b.startTime), end: minutes(b.endTime), label: `o bloqueio "${b.reason}"` });
    }
    for (const a of appointments) {
      if (a.professionalId !== professionalId || a.id === ignoreId || !BUSY.includes(a.status)) continue;
      const start = minutes(timeOf(a.startTime));
      const length = Math.round((a.endTime.getTime() - a.startTime.getTime()) / 60000);
      const name = a.client.phone === WALKIN_PHONE ? a.walkInName || WALKIN_NAME : a.client.name;
      spans.push({ start, end: start + length, label: `o horário de ${name}` });
    }
    return { hours, spans };
  }

  async free(
    businessId: string,
    q: { date: string; professionalId: string; duration: number; ignoreId?: string },
    only?: string
  ): Promise<string[]> {
    this.own(q.professionalId, only);
    await requireProfessional(businessId, q.professionalId);
    const { hours, spans } = await this.spans(prisma, businessId, q.professionalId, q.date, q.ignoreId);
    if (!hours.open) return [];
    const open = minutes(hours.startTime);
    const close = minutes(hours.endTime);

    // De meia em meia hora, mais o minuto em que cada ocupação termina.
    const candidates = new Set<number>();
    for (let m = open; m < close; m += STEP) candidates.add(m);
    spans.forEach((s) => candidates.add(s.end));

    // No dia de hoje, o que já passou há mais de 15 minutos não é oferecido.
    const now = new Date();
    const limit = q.date === dateOf(now) ? minutes(timeOf(now)) - 15 : q.date < dateOf(now) ? Infinity : -1;

    return [...candidates]
      .sort((a, b) => a - b)
      .filter(
        (m) =>
          m >= open &&
          m >= limit &&
          m + q.duration <= close &&
          !spans.some((s) => m < s.end && m + q.duration > s.start)
      )
      .map(clock);
  }

  private async chosenServices(businessId: string, ids: string[], keep: string[] = []) {
    const unique = [...new Set(ids)];
    const rows = await prisma.service.findMany({ where: { businessId, id: { in: unique } } });
    if (rows.length !== unique.length) throw new AppError('Serviço não encontrado', 404);
    if (rows.some((s) => !s.isActive && !keep.includes(s.id))) {
      throw new AppError('Este serviço está inativo', 400);
    }
    return {
      ids: unique,
      duration: rows.reduce((t, s) => t + s.duration, 0),
      price: rows.reduce((t, s) => t + Number(s.price), 0),
    };
  }

  private async requireActive(businessId: string, id: string) {
    await requireProfessional(businessId, id);
    const member = await prisma.user.findUnique({ where: { id, businessId }, select: { isActive: true } });
    if (member && member.isActive === false) throw new AppError('Este profissional está inativo', 400);
  }

  /** Impede que dois pedidos simultâneos marquem o mesmo horário. */
  private async lock(tx: Tx, professionalId: string) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${professionalId}))`;
  }

  private async assertFree(
    tx: Tx,
    businessId: string,
    professionalId: string,
    date: string,
    time: string,
    duration: number,
    ignoreId?: string
  ) {
    const { hours, spans } = await this.spans(tx, businessId, professionalId, date, ignoreId);
    const start = minutes(time);
    const end = start + duration;
    if (!hours.open) throw new AppError('O estabelecimento não abre neste dia', 409);
    if (start < minutes(hours.startTime) || end > minutes(hours.endTime)) {
      throw new AppError(`Fora do horário de funcionamento (${hours.startTime} às ${hours.endTime})`, 409);
    }
    const clash = spans.find((s) => start < s.end && end > s.start);
    if (clash) throw new AppError(`Esse horário bate com ${clash.label}`, 409);
  }

  private async walkInClient(businessId: string) {
    const existing = await prisma.client.findFirst({
      where: { businessId, phone: WALKIN_PHONE },
      select: { id: true },
    });
    if (existing) return existing.id;
    const created = await prisma.client.create({
      data: { businessId, name: WALKIN_NAME, phone: WALKIN_PHONE },
      select: { id: true },
    });
    return created.id;
  }

  /** A agenda não envia nada: quem cuida das mensagens é o módulo do WhatsApp. */
  async create(businessId: string, data: AppointmentInput, only?: string) {
    this.own(data.professionalId, only);
    await this.requireActive(businessId, data.professionalId);
    if (data.clientId) {
      await requireClient(businessId, data.clientId);
      await assertNotBlocked(businessId, data.clientId);
    }
    const service = await this.chosenServices(businessId, data.serviceIds);
    const clientId = data.clientId || (await this.walkInClient(businessId));
    const start = at(data.date, data.time);

    const created = await prisma.$transaction(async (tx) => {
      await this.lock(tx, data.professionalId);
      await this.assertFree(tx, businessId, data.professionalId, data.date, data.time, service.duration);
      return tx.appointment.create({
        data: {
          businessId,
          clientId,
          professionalId: data.professionalId,
          serviceId: service.ids[0],
          extraServiceIds: service.ids.slice(1),
          price: String(service.price),
          walkInName: data.clientId ? null : data.walkInName || null,
          startTime: start,
          endTime: new Date(start.getTime() + service.duration * 60000),
          status: 'PENDING',
          notes: data.notes || null,
        },
        select: { id: true },
      });
    });

    logger.info({ businessId, appointmentId: created.id }, 'Appointment booked');
    return { id: created.id };
  }

  private async find(businessId: string, id: string, only?: string) {
    const found = await prisma.appointment.findFirst({
      where: { id, ...appointmentScope(businessId), ...(only && { professionalId: only }) },
    });
    if (!found) throw new AppError('Agendamento não encontrado', 404);
    return found;
  }

  /** Remarcar, trocar serviço ou profissional, ou só anotar uma observação. */
  async update(businessId: string, id: string, data: Partial<AppointmentInput>, only?: string) {
    this.own(data.professionalId, only);
    const current = await this.find(businessId, id, only);
    const moves = !!(data.date || data.time || data.professionalId || data.serviceIds);
    if (moves && !['PENDING', 'CONFIRMED'].includes(current.status)) {
      throw new AppError('Este horário já foi encerrado. Reabra antes de remarcar.', 409);
    }
    const notes = data.notes === undefined ? {} : { notes: data.notes || null };

    if (!moves) {
      await prisma.appointment.update({ where: { id, businessId }, data: notes });
      return { id };
    }

    const professionalId = data.professionalId ?? current.professionalId;
    if (data.professionalId) await this.requireActive(businessId, data.professionalId);
    const before = [current.serviceId, ...(current.extraServiceIds ?? [])];
    const service = data.serviceIds ? await this.chosenServices(businessId, data.serviceIds, before) : null;
    const length = service?.duration ?? Math.round((current.endTime.getTime() - current.startTime.getTime()) / 60000);
    const date = data.date ?? dateOf(current.startTime);
    const time = data.time ?? timeOf(current.startTime);
    const start = at(date, time);
    const moved = start.getTime() !== current.startTime.getTime();
    // Trocar o dia ou a hora é marcar de novo.
    if (moved) await assertNotBlocked(businessId, current.clientId);

    await prisma.$transaction(async (tx) => {
      await this.lock(tx, professionalId);
      await this.assertFree(tx, businessId, professionalId, date, time, length, id);
      await tx.appointment.update({
        where: { id, businessId },
        data: {
          ...notes,
          professionalId,
          startTime: start,
          endTime: new Date(start.getTime() + length * 60000),
          // Horário novo precisa de nova confirmação.
          ...(moved && { status: 'PENDING', confirmedAt: null }),
          ...(service && {
            serviceId: service.ids[0],
            extraServiceIds: service.ids.slice(1),
            price: String(service.price),
          }),
        },
      });
    });
    if (moved) await notifyChange(businessId, id, 'rescheduled');
    return { id };
  }

  async setStatus(
    businessId: string,
    id: string,
    data: { status: AppointmentStatus; reason?: string },
    only?: string
  ) {
    const current = await this.find(businessId, id, only);
    if (current.status === 'CANCELLED') throw new AppError('Este horário foi cancelado', 409);
    const previous = current.status;
    const closed = previous === 'COMPLETED' || previous === 'NO_SHOW';
    if (closed && data.status !== 'CONFIRMED') {
      throw new AppError('Este horário já foi encerrado. Reabra para mudar.', 409);
    }

    await prisma.$transaction(async (tx) => {
      // Reabrir uma falta volta a ocupar a cadeira: confere se ela continua livre.
      if (previous === 'NO_SHOW' && data.status === 'CONFIRMED') {
        await this.lock(tx, current.professionalId);
        const length = Math.round((current.endTime.getTime() - current.startTime.getTime()) / 60000);
        await this.assertFree(
          tx, businessId, current.professionalId, dateOf(current.startTime), timeOf(current.startTime), length, id
        );
      }
      await tx.appointment.update({
        where: { id, businessId },
        data: {
          status: data.status,
          ...(data.status === 'CONFIRMED' && { confirmedAt: new Date() }),
          ...(data.status === 'CANCELLED' && { cancellationReason: data.reason || null }),
        },
      });
    });

    // Visitas, total gasto e última visita do cliente.
    if (data.status === 'COMPLETED' || previous === 'COMPLETED') {
      await clientsService.updateStats(current.clientId, businessId);
    }
    if (data.status === 'CANCELLED') await notifyChange(businessId, id, 'cancelled');
    return { id, status: data.status };
  }

  async addBlock(businessId: string, data: BlockInput) {
    if (data.professionalId) await requireProfessional(businessId, data.professionalId);
    const created = await prisma.timeBlock.create({ data: { businessId, ...data }, select: { id: true } });
    return { id: created.id };
  }

  async removeBlock(businessId: string, id: string) {
    const { count } = await prisma.timeBlock.deleteMany({ where: { id, businessId } });
    if (!count) throw new AppError('Bloqueio não encontrado', 404);
    return { id };
  }
}

export const agendaService = new AgendaService();
