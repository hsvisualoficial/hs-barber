/** O que o colaborador vê no Início e em Minha conta: só o que é dele. */
import { prisma } from '../../config';
import { WALKIN_NAME, WALKIN_PHONE } from '../../common/walkin';
import { agendaService } from '../agenda/agenda.service';
import { at, dateOf, timeOf } from '../agenda/agenda.time';
import { addDays } from './overview.service';

const cents = (n: number) => Math.round(n * 100) / 100;

class MeService {
  async get(businessId: string, userId: string, from: string, to: string, today = dateOf(new Date())) {
    const mine = { businessId, professionalId: userId };
    const [me, done, todayRows, services, hours, business] = await Promise.all([
      prisma.user.findFirstOrThrow({
        where: { id: userId, businessId },
        select: { name: true, email: true, commission: true },
      }),
      prisma.appointment.findMany({
        where: { ...mine, status: 'COMPLETED', startTime: { gte: at(from, '00:00'), lt: at(addDays(to, 1), '00:00') } },
        select: { price: true, service: { select: { price: true } } },
      }),
      prisma.appointment.findMany({
        where: {
          ...mine,
          status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED', 'NO_SHOW'] },
          startTime: { gte: at(today, '00:00'), lt: at(addDays(today, 1), '00:00') },
        },
        select: {
          id: true,
          startTime: true,
          status: true,
          walkInName: true,
          serviceId: true,
          extraServiceIds: true,
          client: { select: { name: true, phone: true } },
        },
        orderBy: { startTime: 'asc' },
      }),
      prisma.service.findMany({ where: { businessId }, select: { id: true, name: true } }),
      prisma.workingHours.findMany({ where: mine }),
      agendaService.getHours(businessId),
    ]);

    const revenue = cents(done.reduce((sum, a) => sum + Number(a.price ?? a.service.price), 0));
    const percent = me.commission === null ? null : Number(me.commission);
    const names = new Map(services.map((s) => [s.id, s.name]));

    return {
      from,
      to,
      revenue,
      appointments: done.length,
      averageTicket: done.length ? cents(revenue / done.length) : 0,
      commissionPercent: percent,
      commission: percent === null ? null : cents((revenue * percent) / 100),
      name: me.name,
      email: me.email,
      hours: business.week.map((base) => {
        const own = hours.find((h) => h.dayOfWeek === base.day);
        return own ? { day: base.day, open: own.isActive, startTime: own.startTime, endTime: own.endTime } : base;
      }),
      today: todayRows.map((a) => ({
        id: a.id,
        time: timeOf(a.startTime),
        client: a.client.phone === WALKIN_PHONE ? a.walkInName || WALKIN_NAME : a.client.name,
        services: [a.serviceId, ...(a.extraServiceIds ?? [])].map((id) => names.get(id) ?? 'Serviço'),
        status: a.status,
      })),
    };
  }
}

export const meService = new MeService();
