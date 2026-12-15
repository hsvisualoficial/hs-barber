/**
 * Avisos que nascem de uma mudança: horário remarcado, cancelado, ou algo que o cliente fez pelo link.
 * Os outros saem da agenda como ela está (planner.ts); estes precisam saber que houve mudança.
 */
import { logger, prisma } from '../../config';
import { appointmentScope } from '../../common/tenant';
import { WALKIN_PHONE } from '../../common/walkin';
import { keyOf, LATE } from './planner';
import { templatesOf } from './templates';

export type Change = 'rescheduled' | 'cancelled' | 'owner' | 'staff';
/** O que o cliente fez, para o aviso que vai à equipe. */
export type Event = 'new' | 'cancel';

/** O cliente marcou ou cancelou pelo link: avisa o estabelecimento e quem vai atender. */
export async function notifyTeam(businessId: string, appointmentId: string, event: Event): Promise<void> {
  await notifyChange(businessId, appointmentId, 'owner', event);
  await notifyChange(businessId, appointmentId, 'staff', event);
}

/** Nunca derruba a ação que gerou o aviso: se algo falhar, só registra. */
export async function notifyChange(
  businessId: string,
  appointmentId: string,
  kind: Change,
  event?: Event,
  now = new Date()
): Promise<void> {
  try {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      select: { whatsappConnectedAt: true, alertPhone: true },
    });
    if (!business?.whatsappConnectedAt) return;

    const a = await prisma.appointment.findFirst({
      where: { id: appointmentId, ...appointmentScope(businessId) },
      select: {
        id: true, clientId: true, startTime: true, createdAt: true, walkInName: true,
        client: { select: { phone: true, blocked: true } },
      },
    });
    if (!a || a.startTime <= now) return;

    const templates = await templatesOf(businessId);
    if (!templates[kind].active) return;

    if (kind === 'owner') {
      if (!business.alertPhone) return;
    } else if (kind !== 'staff') {
      if (a.walkInName || a.client.phone === WALKIN_PHONE || a.client.blocked) return;
      // Se o cliente ainda não recebeu nada e a reserva ainda vai sair, não há o que corrigir.
      const told = await prisma.outboxMessage.count({
        where: { businessId, appointmentId, status: 'SENT', kind: { in: ['booking', 'confirm', 'reminder', 'rescheduled'] } },
      });
      const bookingComing =
        templates.booking.active &&
        a.createdAt.getTime() >= Math.max(business.whatsappConnectedAt.getTime(), now.getTime() - LATE);
      if (!told && bookingComing) return;
    }

    await prisma.outboxMessage.createMany({
      data: [{
        businessId,
        clientId: a.clientId,
        appointmentId: a.id,
        kind,
        dedupeKey: `${keyOf(kind, a.id, a.startTime)}:${now.getTime()}${event ? `:${event}` : ''}`,
        scheduledFor: now,
      }],
      skipDuplicates: true,
    });
  } catch (error) {
    logger.error({ businessId, appointmentId, err: (error as Error).message }, 'Aviso de mudança não entrou na fila');
  }
}
