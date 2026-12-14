import { prisma, redis, logger } from '../../config';
import { AppError } from '../../common/errors';
import { hashPassword, generateProvisionalPassword } from '../../common/utils/password';
import { UserRole, BusinessStatus } from '@prisma/client';

interface CreateBusinessInput {
  name: string;
  slug: string;
  phone: string;
  email?: string;
  type?: 'SALON' | 'BARBERSHOP' | 'AESTHETICS' | 'SPA' | 'OTHER';
  ownerName: string;
  ownerPhone: string;
  ownerEmail: string;
}

export class ManagerService {
  /**
   * List all businesses with basic info
   */
  async listBusinesses(params: { page?: number; limit?: number; status?: string; search?: string }) {
    const { page = 1, limit = 20, status, search } = params;
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { slug: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search } },
        { email: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [businesses, total] = await Promise.all([
      prisma.business.findMany({
        where,
        select: {
          id: true,
          name: true,
          slug: true,
          phone: true,
          email: true,
          type: true,
          status: true,
          whatsappConnected: true,
          createdAt: true,
          updatedAt: true,
          users: {
            where: { role: UserRole.OWNER },
            select: { id: true, name: true, email: true, phone: true },
            orderBy: { createdAt: 'asc' },
            take: 1,
          },
          _count: {
            select: {
              users: true,
              appointments: true,
              clients: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.business.count({ where }),
    ]);

    return {
      data: businesses,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Get business details
   */
  async getBusiness(businessId: string) {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
      include: {
        users: {
          select: {
            id: true,
            name: true,
            phone: true,
            email: true,
            role: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
          },
          orderBy: { role: 'asc' },
        },
        _count: {
          select: {
            users: true,
            appointments: true,
            clients: true,
            services: true,
          },
        },
      },
    });

    if (!business) {
      throw new AppError('Estabelecimento não encontrado', 404);
    }

    return business;
  }

  /**
   * Create a new business with owner
   */
  async createBusiness(input: CreateBusinessInput) {
    // Check if slug is unique
    const existingSlug = await prisma.business.findUnique({
      where: { slug: input.slug },
    });

    if (existingSlug) {
      throw new AppError('Slug já está em uso', 409);
    }

    // Check if phone is unique
    const existingPhone = await prisma.business.findUnique({
      where: { phone: input.phone },
    });

    if (existingPhone) {
      throw new AppError('Telefone já está em uso', 409);
    }

    const ownerEmail = input.ownerEmail.toLowerCase().trim();
    const emailInUse = await prisma.user.findFirst({
      where: { email: { equals: ownerEmail, mode: 'insensitive' }, passwordHash: { not: null } },
    });
    if (emailInUse) {
      throw new AppError('Este e-mail já é usado para entrar em outro cadastro', 409);
    }
    // A entrada é uma só: o e-mail do gestor não pode ser também o de um dono.
    const emailDoGestor = await prisma.manager.findUnique({ where: { email: ownerEmail } });
    if (emailDoGestor) {
      throw new AppError('Este é o e-mail do gestor. Use outro e-mail para o dono', 409);
    }

    // Generate provisional password for owner
    const provisionalPassword = generateProvisionalPassword();
    const { hash, salt } = await hashPassword(provisionalPassword);

    const business = await prisma.$transaction(async (tx) => {
      // Create business
      const newBusiness = await tx.business.create({
        data: {
          name: input.name,
          slug: input.slug,
          phone: input.phone,
          email: input.email,
          type: input.type || 'SALON',
          status: 'ACTIVE',
        },
      });

      // Create owner user
      await tx.user.create({
        data: {
          businessId: newBusiness.id,
          name: input.ownerName,
          phone: input.ownerPhone,
          email: ownerEmail,
          role: UserRole.OWNER,
          isActive: true,
          passwordHash: hash,
          passwordSalt: salt,
          passwordProvisional: true,
        },
      });

      return newBusiness;
    });

    logger.info({ businessId: business.id, slug: business.slug }, 'Business created with owner');

    return {
      business,
      ownerProvisionalPassword: provisionalPassword,
    };
  }

  /**
   * Generate provisional password for a user
   */
  async generateProvisionalPassword(businessId: string, userId: string) {
    const user = await prisma.user.findFirst({
      where: { id: userId, businessId },
    });

    if (!user) {
      throw new AppError('Usuário não encontrado', 404);
    }

    if (!user.email) {
      throw new AppError('Este usuário não tem e-mail cadastrado para entrar', 400);
    }

    const emailInUse = await prisma.user.findFirst({
      where: {
        id: { not: userId },
        email: { equals: user.email, mode: 'insensitive' },
        passwordHash: { not: null },
      },
    });
    if (emailInUse) {
      throw new AppError('Este e-mail já é usado para entrar em outro cadastro', 409);
    }

    const provisionalPassword = generateProvisionalPassword();
    const { hash, salt } = await hashPassword(provisionalPassword);

    await prisma.user.update({
      where: { id: userId, businessId },
      data: {
        passwordHash: hash,
        passwordSalt: salt,
        passwordProvisional: true,
        passwordChangedAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    // Revoke existing sessions
    await redis.del(`refresh:${userId}`);

    logger.info({ userId, businessId }, 'Provisional password generated for user');

    return provisionalPassword;
  }

  /**
   * Block a business
   */
  async blockBusiness(businessId: string) {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
    });

    if (!business) {
      throw new AppError('Estabelecimento não encontrado', 404);
    }

    if (business.status === BusinessStatus.BLOCKED) {
      throw new AppError('Estabelecimento já está bloqueado', 400);
    }

    await prisma.$transaction([
      prisma.business.update({
        where: { id: businessId },
        data: { status: BusinessStatus.BLOCKED },
      }),
      // Revoke all user sessions for this business
      prisma.user.updateMany({
        where: { businessId },
        data: { lastLoginAt: new Date() }, // Just to touch the record
      }),
    ]);

    // Revoke all refresh tokens for users in this business
    const users = await prisma.user.findMany({
      where: { businessId },
      select: { id: true },
    });

    for (const user of users) {
      await redis.del(`refresh:${user.id}`);
    }

    logger.info({ businessId }, 'Business blocked');

    return { success: true };
  }

  /**
   * Unblock a business
   */
  async unblockBusiness(businessId: string) {
    const business = await prisma.business.findUnique({
      where: { id: businessId },
    });

    if (!business) {
      throw new AppError('Estabelecimento não encontrado', 404);
    }

    if (business.status !== BusinessStatus.BLOCKED) {
      throw new AppError('Estabelecimento não está bloqueado', 400);
    }

    await prisma.business.update({
      where: { id: businessId },
      data: { status: BusinessStatus.ACTIVE },
    });

    logger.info({ businessId }, 'Business unblocked');

    return { success: true };
  }
}

export const managerService = new ManagerService();