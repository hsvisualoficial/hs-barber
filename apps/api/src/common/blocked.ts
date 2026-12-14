import { prisma } from '../config';
import { AppError } from './errors';

/** Cliente bloqueado não é agendado. O motivo só vai para quem é da equipe. */
export async function assertNotBlocked(businessId: string, clientId: string, showReason = true) {
  const client = await prisma.client.findUnique({
    where: { id: clientId, businessId },
    select: { blocked: true, blockReason: true },
  });
  if (!client?.blocked) return;
  const reason = showReason && client.blockReason ? ` Motivo: ${client.blockReason}` : '';
  throw new AppError(`Cliente bloqueado para agendamento. Para marcar, libere na tela Clientes.${reason}`, 409);
}
