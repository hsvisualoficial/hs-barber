import { prisma, redis, logger } from '../../config';
import { authService } from '../auth/auth.service';
import { AppError } from '../../common/errors';
import { requireProfessional } from '../../common/tenant';

export interface TeamData {
  name?: string;
  phone?: string;
  commission?: number | null;
  serviceIds?: string[];
  isActive?: boolean;
  photo?: string | null;
}

const COLORS = ['#b30f1b', '#1f6f8b', '#6f6c66', '#8a6d1f', '#4a5d23', '#6b3f69'];
const MEMBER_ROLES = ['OWNER', 'ADMIN', 'PROFESSIONAL'] as const;

class TeamService {
  /** Toda a equipe do estabelecimento, inclusive inativos. Nunca devolve dados de senha. */
  async list(businessId: string) {
    const members = await prisma.user.findMany({
      where: { businessId, role: { in: [...MEMBER_ROLES] } },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        commission: true,
        isActive: true,
        email: true,
        passwordHash: true,
        photo: { select: { data: true } },
        services: { where: { service: { businessId } }, select: { serviceId: true } },
      },
      orderBy: { createdAt: 'asc' },
    });

    return members.map(({ photo, services, commission, passwordHash, ...member }) => ({
      ...member,
      hasAccess: !!passwordHash,
      commission: commission === null || commission === undefined ? null : Number(commission),
      photo: photo?.data ?? null,
      serviceIds: (services ?? []).map((s) => s.serviceId),
    }));
  }

  async create(businessId: string, data: TeamData) {
    const phone = data.phone!.replace(/\D/g, '');
    await this.ensurePhoneIsFree(businessId, phone);
    await this.checkServices(businessId, data.serviceIds);
    const total = await prisma.user.count({ where: { businessId } });

    const member = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          businessId,
          name: data.name!,
          phone,
          role: 'PROFESSIONAL',
          color: COLORS[total % COLORS.length],
          commission: data.commission == null ? null : String(data.commission),
          isActive: data.isActive ?? true,
        },
        select: { id: true },
      });
      await this.saveRelations(tx, businessId, created.id, data);

      // Começa com o horário do estabelecimento, se houver.
      const hours = await tx.workingHours.findMany({ where: { businessId, professionalId: null } });
      if (hours.length) {
        await tx.workingHours.createMany({
          data: hours.map((h) => ({
            businessId,
            professionalId: created.id,
            dayOfWeek: h.dayOfWeek,
            startTime: h.startTime,
            endTime: h.endTime,
            breakStart: h.breakStart,
            breakEnd: h.breakEnd,
            isActive: h.isActive,
          })),
        });
      }
      return created;
    });

    logger.info({ businessId, professionalId: member.id }, 'Team member added');
    return { id: member.id };
  }

  async update(id: string, businessId: string, data: TeamData) {
    await requireProfessional(businessId, id);
    const current = await prisma.user.findUnique({ where: { id, businessId }, select: { role: true } });

    // O dono não pode se desativar: ficaria sem acesso ao próprio sistema.
    if (current?.role === 'OWNER' && data.isActive === false) {
      throw new AppError('O dono do estabelecimento não pode ficar inativo', 400);
    }
    const phone = data.phone?.replace(/\D/g, '');
    if (phone) await this.ensurePhoneIsFree(businessId, phone, id);
    await this.checkServices(businessId, data.serviceIds);

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id, businessId },
        data: {
          ...(data.name && { name: data.name }),
          ...(phone && { phone }),
          ...(data.commission !== undefined && {
            commission: data.commission === null ? null : String(data.commission),
          }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
        },
      });
      await this.saveRelations(tx, businessId, id, data);
    });

    return { id };
  }

  /** Libera (ou refaz) o acesso. A senha provisória é devolvida uma única vez. */
  async grantAccess(id: string, businessId: string, email: string) {
    const member = await this.collaborator(id, businessId);
    if (!member.isActive) throw new AppError('Ative este cadastro antes de liberar o acesso', 400);
    // Um e-mail só entra em um lugar, inclusive o do gestor geral.
    const [user, manager] = await Promise.all([
      prisma.user.findFirst({
        where: { id: { not: id }, email: { equals: email, mode: 'insensitive' }, passwordHash: { not: null } },
        select: { id: true },
      }),
      prisma.manager.findFirst({ where: { email: { equals: email, mode: 'insensitive' } }, select: { id: true } }),
    ]);
    if (user || manager) throw new AppError('Este e-mail já é usado para entrar em outro cadastro', 409);

    await prisma.user.update({ where: { id, businessId }, data: { email } });
    const password = await authService.setProvisionalPassword(id, businessId);
    return { email, password };
  }

  async removeAccess(id: string, businessId: string) {
    await this.collaborator(id, businessId);
    await prisma.user.update({
      where: { id, businessId },
      data: { passwordHash: null, passwordSalt: null, passwordProvisional: false },
    });
    await redis.del(`refresh:${id}`);
    logger.info({ businessId, professionalId: id }, 'Team member access removed');
    return { id };
  }

  private async collaborator(id: string, businessId: string) {
    await requireProfessional(businessId, id);
    const member = await prisma.user.findUnique({
      where: { id, businessId },
      select: { role: true, isActive: true },
    });
    if (!member || member.role === 'OWNER' || member.role === 'ADMIN') {
      throw new AppError('O acesso do dono não é mudado por aqui', 400);
    }
    return member;
  }

  private async saveRelations(
    tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
    businessId: string,
    userId: string,
    data: TeamData
  ) {
    if (data.serviceIds) {
      const wanted = [...new Set(data.serviceIds)];
      await tx.serviceProfessional.deleteMany({
        where: { professionalId: userId, serviceId: { notIn: wanted }, service: { businessId } },
      });
      if (wanted.length) {
        // Mantém os vínculos que já existem (e seus ajustes de preço/duração).
        await tx.serviceProfessional.createMany({
          data: wanted.map((serviceId) => ({ serviceId, professionalId: userId })),
          skipDuplicates: true,
        });
      }
    }
    if (data.photo === null) {
      await tx.userPhoto.deleteMany({ where: { userId, user: { businessId } } });
    } else if (data.photo) {
      await tx.userPhoto.upsert({
        where: { userId },
        create: { userId, data: data.photo },
        update: { data: data.photo },
      });
    }
  }

  private async checkServices(businessId: string, ids?: string[]) {
    if (!ids?.length) return;
    const count = await prisma.service.count({ where: { businessId, id: { in: ids } } });
    if (count !== new Set(ids).size) throw new AppError('Serviço não encontrado', 404);
  }

  private async ensurePhoneIsFree(businessId: string, phone: string, ignoreId?: string) {
    const local = phone.length > 11 && phone.startsWith('55') ? phone.slice(2) : phone;
    const existing = await prisma.user.findFirst({
      where: {
        businessId,
        phone: { in: [local, `55${local}`] },
        ...(ignoreId && { id: { not: ignoreId } }),
      },
      select: { name: true },
    });
    if (existing) throw new AppError(`Este WhatsApp já é de ${existing.name}`, 409);
  }
}

export const teamService = new TeamService();
