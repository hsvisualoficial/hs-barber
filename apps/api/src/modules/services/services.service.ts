import { prisma, logger } from '../../config';
import { AppError } from '../../common/errors';
import { requireProfessional, requireService } from '../../common/tenant';

interface CreateServiceDTO {
  businessId: string;
  name: string;
  description?: string;
  duration: number;
  price: number;
  professionalIds?: string[];
  category?: string | null;
  returnDays?: number | null;
  isActive?: boolean;
}

interface UpdateServiceDTO {
  name?: string;
  description?: string;
  duration?: number;
  price?: number;
  isActive?: boolean;
  professionalIds?: string[];
  category?: string | null;
  returnDays?: number | null;
}

export class ServicesService {
  private async checkProfessionals(businessId: string, ids?: string[]) {
    if (!ids?.length) return;
    const count = await prisma.user.count({ where: { businessId, id: { in: ids } } });
    if (count !== new Set(ids).size) throw new AppError('Profissional não encontrado', 404);
  }

  /**
   * Create new service
   */
  async create(data: CreateServiceDTO): Promise<any> {
    await this.checkProfessionals(data.businessId, data.professionalIds);
    // Check if service with same name exists
    const existing = await prisma.service.findFirst({
      where: {
        businessId: data.businessId,
        name: { equals: data.name, mode: 'insensitive' },
      },
    });

    if (existing) {
      throw new AppError('Já existe um serviço com este nome', 409);
    }

    const service = await prisma.service.create({
      data: {
        businessId: data.businessId,
        name: data.name,
        description: data.description,
        duration: data.duration,
        price: String(data.price),
        category: data.category,
        returnDays: data.returnDays,
        isActive: data.isActive ?? true,
        ...(data.professionalIds && {
          professionals: {
            createMany: {
              data: data.professionalIds.map(id => ({
                professionalId: id,
              })),
            },
          },
        }),
      },
      include: {
        professionals: {
          where: { professional: { businessId: data.businessId } },
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                color: true,
              },
            },
          },
        },
      },
    });

    logger.info({ businessId: data.businessId, serviceId: service.id }, 'Service created');

    return service;
  }

  /**
   * Get all services for a business
   */
  async setPhoto(serviceId: string, businessId: string, data: string | null): Promise<void> {
    await requireService(businessId, serviceId);
    if (data === null) {
      await prisma.servicePhoto.deleteMany({ where: { serviceId } });
      return;
    }
    await prisma.servicePhoto.upsert({ where: { serviceId }, create: { serviceId, data }, update: { data } });
  }

  async getAll(businessId: string, includeInactive = false): Promise<any[]> {
    const services = await prisma.service.findMany({
      where: {
        businessId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      include: {
        photo: { select: { data: true } },
        professionals: {
          where: { professional: { businessId } },
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                color: true,
              },
            },
          },
        },
        _count: {
          select: {
            appointments: {
              where: {
                businessId,
                status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
              },
            },
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    });

    return services;
  }

  /**
   * Get service by ID
   */
  async getById(id: string, businessId: string): Promise<any> {
    const service = await prisma.service.findUnique({
      where: { id, businessId },
      include: {
        professionals: {
          where: { professional: { businessId } },
          include: {
            professional: {
              select: {
                id: true,
                name: true,
                color: true,
                phone: true,
              },
            },
          },
        },
      },
    });

    if (!service) {
      throw new AppError('Serviço não encontrado', 404);
    }

    return service;
  }

  /**
   * Update service
   */
  async update(id: string, businessId: string, data: UpdateServiceDTO): Promise<any> {
    await requireService(businessId, id);
    await this.checkProfessionals(businessId, data.professionalIds);

    // Check if changing name and new name already exists
    if (data.name) {
      const existing = await prisma.service.findFirst({
        where: {
          businessId,
          name: { equals: data.name, mode: 'insensitive' },
          id: { not: id },
        },
      });

      if (existing) {
        throw new AppError('Já existe um serviço com este nome', 409);
      }
    }

    const service = await prisma.$transaction(async tx => {
      if (data.professionalIds) {
        await tx.serviceProfessional.deleteMany({
          where: { serviceId: id, service: { businessId }, professional: { businessId } },
        });
      }
      return tx.service.update({
        where: { id, businessId },
        data: {
          ...(data.name && { name: data.name }),
          ...(data.description !== undefined && { description: data.description }),
          ...(data.duration && { duration: data.duration }),
          ...(data.price !== undefined && { price: String(data.price) }),
          ...(data.category !== undefined && { category: data.category }),
          ...(data.returnDays !== undefined && { returnDays: data.returnDays }),
          ...(data.isActive !== undefined && { isActive: data.isActive }),
          ...(data.professionalIds && {
            professionals: {
              createMany: {
                data: data.professionalIds.map(professionalId => ({ professionalId })),
              },
            },
          }),
        },
        include: {
          professionals: {
            where: { professional: { businessId } },
            include: {
              professional: {
                select: { id: true, name: true, color: true },
              },
            },
          },
        },
      });
    });

    logger.info({ serviceId: id }, 'Service updated');

    return service;
  }

  /**
   * Delete service (soft delete)
   */
  async delete(id: string, businessId: string): Promise<void> {
    await requireService(businessId, id);
    await prisma.service.update({
      where: { id, businessId },
      data: { isActive: false },
    });

    logger.info({ serviceId: id }, 'Service deleted');
  }

  /**
   * Get services by professional
   */
  async getByProfessional(professionalId: string, businessId: string): Promise<any[]> {
    await requireProfessional(businessId, professionalId);
    const services = await prisma.service.findMany({
      where: {
        businessId,
        isActive: true,
        professionals: {
          some: {
            professionalId,
          },
        },
      },
      include: {
        professionals: {
          where: { professionalId },
          select: {
            customDuration: true,
            customPrice: true,
          },
        },
      },
    });

    // Apply custom duration/price if set
    return services.map(service => ({
      ...service,
      duration: service.professionals[0]?.customDuration || service.duration,
      price: service.professionals[0]?.customPrice || service.price,
    }));
  }

  /**
   * Assign professionals to service
   */
  async assignProfessionals(
    serviceId: string,
    businessId: string,
    professionalIds: string[]
  ): Promise<void> {
    await this.update(serviceId, businessId, { professionalIds });

    logger.info({ serviceId, professionalIds }, 'Professionals assigned to service');
  }
}

export const servicesService = new ServicesService();
