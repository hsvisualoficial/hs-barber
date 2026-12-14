/**
 * Clientes vistos por um colaborador: nome, WhatsApp e o histórico com ele.
 * Nada de CPF, endereço, observações do dono nem valores.
 */
import { Prisma } from '@prisma/client';
import { prisma } from '../../config';
import { AppError } from '../../common/errors';
import { WALKIN_PHONE } from '../../common/walkin';

const campos = (userId: string) =>
  ({
    id: true,
    name: true,
    phone: true,
    blocked: true,
    photo: { select: { data: true } },
    appointments: {
      where: { professionalId: userId, status: 'COMPLETED' },
      orderBy: { startTime: 'desc' },
      select: { id: true, startTime: true, status: true, service: { select: { name: true } } },
    },
  }) satisfies Prisma.ClientSelect;

type Linha = Prisma.ClientGetPayload<{ select: ReturnType<typeof campos> }>;

const resumo = (c: Linha, historico: number) => ({
  ...c,
  appointments: c.appointments.slice(0, historico),
  totalAppointments: c.appointments.length,
  lastVisitAt: c.appointments[0]?.startTime ?? null,
});

export const staffClients = {
  async list(businessId: string, userId: string, search: string | undefined, page: number, limit: number) {
    const digits = search?.replace(/\D/g, '');
    const where: Prisma.ClientWhereInput = {
      businessId,
      phone: { not: WALKIN_PHONE },
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          ...(digits ? [{ phone: { contains: digits } }] : []),
        ],
      }),
    };
    const [rows, total] = await Promise.all([
      prisma.client.findMany({ where, select: campos(userId), orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
      prisma.client.count({ where }),
    ]);
    return { clients: rows.map((c) => resumo(c, 5)), total };
  },

  async get(businessId: string, userId: string, id: string) {
    const client = await prisma.client.findFirst({ where: { id, businessId }, select: campos(userId) });
    if (!client) throw new AppError('Cliente não encontrado', 404);
    return resumo(client, 20);
  },
};
