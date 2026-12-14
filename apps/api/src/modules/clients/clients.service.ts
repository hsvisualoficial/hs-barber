import { Prisma } from '@prisma/client';
import { prisma, logger } from '../../config';
import { AppError } from '../../common/errors';
import { appointmentScope, requireClient, requireProfessional } from '../../common/tenant';
import { WALKIN_PHONE } from '../../common/walkin';

interface CreateClientDTO {
  businessId: string;
  name: string;
  phone: string;
  email?: string | null;
  birthDate?: Date | null;
  notes?: string;
  preferredProfessionalId?: string;
  cpf?: string | null;
  instagram?: string | null;
  address?: Record<string, string> | null;
  blocked?: boolean;
  blockReason?: string | null;
}

interface UpdateClientDTO {
  name?: string;
  phone?: string;
  email?: string | null;
  birthDate?: Date | null;
  notes?: string;
  preferredProfessionalId?: string;
  cpf?: string | null;
  instagram?: string | null;
  address?: Record<string, string> | null;
  blocked?: boolean;
  blockReason?: string | null;
}

interface ClientFilters {
  search?: string;
  hasAppointments?: boolean;
  lastVisitAfter?: Date;
  lastVisitBefore?: Date;
}

/** Só o que foi enviado; o endereço vazio apaga a coluna. */
function details(data: UpdateClientDTO) {
  return {
    ...(data.cpf !== undefined && { cpf: data.cpf }),
    ...(data.instagram !== undefined && { instagram: data.instagram }),
    ...(data.address !== undefined && { address: data.address ?? Prisma.DbNull }),
    ...(data.blocked !== undefined && { blocked: data.blocked }),
    ...(data.blockReason !== undefined && { blockReason: data.blockReason }),
    // Liberou, o motivo antigo não fica guardado.
    ...(data.blocked === false && { blockReason: null }),
  };
}

export class ClientsService {
  /**
   * Create or get existing client
   */
  async createOrGet(data: CreateClientDTO): Promise<any> {
    if (data.preferredProfessionalId) {
      await requireProfessional(data.businessId, data.preferredProfessionalId);
    }
    const normalizedPhone = data.phone.replace(/\D/g, '');

    // Check if client exists
    let client = await prisma.client.findFirst({
      where: {
        businessId: data.businessId,
        phone: normalizedPhone,
      },
    });

    if (client) {
      // Update name if it was auto-generated
      if (client.name === 'Novo Cliente' && data.name !== 'Novo Cliente') {
        client = await prisma.client.update({
          where: { id: client.id, businessId: data.businessId },
          data: { name: data.name, ...details(data) },
        });
      }
      return client;
    }

    // Create new client
    client = await prisma.client.create({
      data: {
        businessId: data.businessId,
        name: data.name,
        phone: normalizedPhone,
        email: data.email,
        birthDate: data.birthDate,
        notes: data.notes,
        preferredProfessionalId: data.preferredProfessionalId,
        ...details(data),
      },
    });

    logger.info({ businessId: data.businessId, clientId: client.id }, 'Client created');

    return client;
  }

  /**
   * Get all clients for a business
   */
  async getAll(
    businessId: string,
    filters: ClientFilters = {},
    page = 1,
    limit = 20
  ): Promise<{ clients: any[]; total: number; pages: number }> {
    // "Cliente avulso" da agenda não é um cadastro: fica fora da lista.
    const where: any = { businessId, phone: { not: WALKIN_PHONE } };

    if (filters.search) {
      // Sem número na busca, não filtra por telefone ("" casaria com todo mundo).
      const digits = filters.search.replace(/\D/g, '');
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        ...(digits ? [{ phone: { contains: digits } }] : []),
        { email: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    if (filters.hasAppointments === true) {
      where.totalAppointments = { gt: 0 };
    } else if (filters.hasAppointments === false) {
      where.totalAppointments = 0;
    }

    if (filters.lastVisitAfter) {
      where.lastVisitAt = { gte: filters.lastVisitAfter };
    }

    if (filters.lastVisitBefore) {
      where.lastVisitAt = {
        ...where.lastVisitAt,
        lte: filters.lastVisitBefore,
      };
    }

    const [clients, total] = await Promise.all([
      prisma.client.findMany({
        where,
        include: {
          photo: { select: { data: true } },
          appointments: {
            where: appointmentScope(businessId),
            take: 5,
            orderBy: { startTime: 'desc' },
            include: {
              service: { select: { name: true } },
              professional: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.client.count({ where }),
    ]);

    return {
      clients,
      total,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Get client by ID with full history
   */
  async getById(id: string, businessId: string): Promise<any> {
    const client = await prisma.client.findUnique({
      where: { id, businessId },
      include: {
        appointments: {
          where: appointmentScope(businessId),
          orderBy: { startTime: 'desc' },
          include: {
            service: true,
            professional: { select: { id: true, name: true, color: true } },
          },
        },
        messages: {
          where: { businessId },
          take: 50,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!client) {
      throw new AppError('Cliente não encontrado', 404);
    }

    return client;
  }

  /**
   * Get client by phone
   */
  async getByPhone(businessId: string, phone: string): Promise<any> {
    const normalizedPhone = phone.replace(/\D/g, '');

    const client = await prisma.client.findFirst({
      where: {
        businessId,
        phone: normalizedPhone,
      },
    });

    return client;
  }

  /**
   * Update client
   */
  async update(id: string, businessId: string, data: UpdateClientDTO): Promise<any> {
    await requireClient(businessId, id);
    if (data.phone) await this.ensurePhoneIsFree(businessId, data.phone, id);
    if (data.preferredProfessionalId) {
      await requireProfessional(businessId, data.preferredProfessionalId);
    }
    const client = await prisma.client.update({
      where: { id, businessId },
      data: {
        ...(data.name && { name: data.name }),
        ...(data.phone && { phone: data.phone.replace(/\D/g, '') }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.birthDate !== undefined && { birthDate: data.birthDate }),
        ...(data.notes !== undefined && { notes: data.notes }),
        ...details(data),
        ...(data.preferredProfessionalId !== undefined && {
          preferredProfessionalId: data.preferredProfessionalId,
        }),
      },
    });

    return client;
  }

  /** Um WhatsApp por cliente, com ou sem o 55 na frente. */
  async ensurePhoneIsFree(businessId: string, phone: string, exceptId?: string): Promise<void> {
    const digits = phone.replace(/\D/g, '');
    const local = digits.length > 11 && digits.startsWith('55') ? digits.slice(2) : digits;
    const existing = await prisma.client.findFirst({
      where: {
        businessId,
        phone: { in: [local, `55${local}`] },
        ...(exceptId && { id: { not: exceptId } }),
      },
    });
    // No cadastro, o contato "Novo Cliente" criado pelo WhatsApp só ganha o nome.
    if (existing && (exceptId || existing.name !== 'Novo Cliente')) {
      throw new AppError(`Já existe um cliente com este WhatsApp: ${existing.name}`, 409);
    }
  }

  async setPhoto(clientId: string, businessId: string, data: string | null): Promise<void> {
    await requireClient(businessId, clientId);
    if (data === null) {
      await prisma.clientPhoto.deleteMany({ where: { clientId } });
      return;
    }
    await prisma.clientPhoto.upsert({ where: { clientId }, create: { clientId, data }, update: { data } });
  }

  async getSummary(businessId: string, now = new Date()) {
    const cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const month = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Sao_Paulo', month: 'numeric' }).format(now));
    const [total, inactive30, birthdays] = await Promise.all([
      prisma.client.count({ where: { businessId, phone: { not: WALKIN_PHONE } } }),
      prisma.client.count({ where: { businessId, totalAppointments: { gt: 0 }, lastVisitAt: { lt: cutoff } } }),
      prisma.client.findMany({ where: { businessId, birthDate: { not: null } }, select: { birthDate: true } }),
    ]);
    const birthdaysThisMonth = birthdays.filter(c => c.birthDate!.getUTCMonth() + 1 === month).length;
    return { total, inactive30, birthdaysThisMonth };
  }

  /**
   * Delete client (hard delete - GDPR compliance)
   */
  async delete(id: string, businessId: string): Promise<void> {
    // Uma exclusão em cascata também pode atingir vínculos antigos de outra empresa.
    const redemption = { client: { businessId }, reward: { program: { businessId } } };
    const where = {
      id,
      businessId,
      messages: { every: { businessId } },
      appointments: {
        every: {
          businessId,
          payments: { every: { businessId } },
          NOT: { rating: { businessId: { not: businessId } } },
        },
      },
      payments: { every: { businessId } },
      ratings: { every: { businessId } },
      waitlistEntries: { every: { businessId } },
      automationLogs: { every: { automation: { businessId } } },
      campaignRecipients: { every: { campaign: { businessId } } },
      loyaltyRedemptions: { every: { ...redemption, loyaltyPoints: { businessId } } },
      OR: [
        { loyaltyPoints: null },
        { loyaltyPoints: { businessId, redemptions: { every: redemption } } },
      ],
    };
    await prisma.$transaction(async tx => {
      const client = await tx.client.findUnique({ where, select: { id: true } });
      if (!client) throw new AppError('Cliente não encontrado', 404);
      await tx.message.deleteMany({ where: { clientId: id, businessId } });
      await tx.appointment.deleteMany({ where: { clientId: id, businessId } });
      await tx.client.delete({ where });
    });

    logger.info({ clientId: id }, 'Client deleted');
  }

  /**
   * Update client stats after appointment
   */
  async updateStats(clientId: string, businessId: string): Promise<void> {
    await requireClient(businessId, clientId);
    // Sem cadastro não há histórico: assim o avulso nunca entra em lista de retorno ou campanha por visita.
    const who = await prisma.client.findUnique({ where: { id: clientId, businessId }, select: { phone: true } });
    if (who?.phone === WALKIN_PHONE) return;
    const appointments = await prisma.appointment.findMany({
      where: {
        ...appointmentScope(businessId),
        clientId,
        status: 'COMPLETED',
      },
      include: {
        service: true,
      },
      orderBy: { startTime: 'desc' },
    });

    const totalAppointments = appointments.length;
    const totalSpent = appointments.reduce(
      (sum, app) => sum + Number(app.price ?? app.service.price),
      0
    );
    const lastVisitAt = appointments[0]?.startTime || null;

    await prisma.client.update({
      where: { id: clientId, businessId },
      data: {
        totalAppointments,
        totalSpent: String(totalSpent),
        lastVisitAt,
      },
    });
  }

  /**
   * Get clients with birthday in date range
   */
  async getUpcomingBirthdays(
    businessId: string,
    startDate: Date,
    endDate: Date
  ): Promise<any[]> {
    const clients = await prisma.client.findMany({
      where: {
        businessId,
        birthDate: { not: null },
      },
    });

    // Filter by birthday in range
    return clients.filter(client => {
      if (!client.birthDate) return false;

      const birthday = new Date(client.birthDate);
      const thisYearBirthday = new Date(
        startDate.getFullYear(),
        birthday.getMonth(),
        birthday.getDate()
      );

      return thisYearBirthday >= startDate && thisYearBirthday <= endDate;
    });
  }

  /**
   * Get inactive clients (no visit in X days)
   */
  async getInactiveClients(businessId: string, inactiveDays = 60): Promise<any[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - inactiveDays);

    const clients = await prisma.client.findMany({
      where: {
        businessId,
        totalAppointments: { gt: 0 },
        lastVisitAt: { lt: cutoffDate },
      },
      orderBy: { lastVisitAt: 'asc' },
    });

    return clients;
  }
}

export const clientsService = new ClientsService();
