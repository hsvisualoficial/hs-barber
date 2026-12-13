import { prisma } from '../config';
import { AppError } from './errors';

function checkId(id: string) {
  // Impede que o Prisma interprete objetos enviados em filtros como operadores.
  if (typeof id !== 'string' || !id) throw new AppError('Registro não encontrado', 404);
}

export async function requireProfessional(businessId: string, id: string) {
  checkId(id);
  const professional = await prisma.user.findUnique({
    where: { id, businessId },
    select: { id: true },
  });
  if (!professional) throw new AppError('Profissional não encontrado', 404);
}

export async function requireClient(businessId: string, id: string) {
  checkId(id);
  const client = await prisma.client.findUnique({
    where: { id, businessId },
    select: { id: true },
  });
  if (!client) throw new AppError('Cliente não encontrado', 404);
}

export async function requireService(businessId: string, id: string) {
  checkId(id);
  const service = await prisma.service.findUnique({
    where: { id, businessId },
    select: { id: true, duration: true },
  });
  if (!service) throw new AppError('Serviço não encontrado', 404);
  return service;
}

// Impede que vínculos antigos incorretos revelem dados em consultas com include.
export function appointmentScope(businessId: string) {
  return {
    businessId,
    professional: { businessId },
    client: { businessId },
    service: { businessId },
  };
}

interface References {
  clientId?: string;
  professionalId?: string;
  serviceId?: string;
  appointmentId?: string;
  productId?: string;
}

export async function requireReferences(businessId: string, refs: References): Promise<void> {
  const { clientId, professionalId, serviceId, appointmentId, productId } = refs;
  if (clientId !== undefined) await requireClient(businessId, clientId);
  if (professionalId !== undefined) await requireProfessional(businessId, professionalId);
  if (serviceId !== undefined) await requireService(businessId, serviceId);
  if (appointmentId !== undefined) {
    checkId(appointmentId);
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId, ...appointmentScope(businessId) },
      select: { id: true },
    });
    if (!appointment) throw new AppError('Agendamento não encontrado', 404);
  }
  if (productId !== undefined) {
    checkId(productId);
    const product = await prisma.product.findUnique({
      where: { id: productId, businessId },
      select: { id: true },
    });
    if (!product) throw new AppError('Produto não encontrado', 404);
  }
}
