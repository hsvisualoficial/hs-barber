import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { managerService } from './manager.service';

const listBusinessesQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.enum(['PENDING', 'ACTIVE', 'SUSPENDED', 'BLOCKED', 'CANCELLED']).optional(),
  search: z.string().optional(),
});

const getBusinessParamsSchema = z.object({
  businessId: z.string().cuid(),
});

const createBusinessBodySchema = z.object({
  name: z.string().min(2).max(100),
  slug: z.string().min(2).max(50).regex(/^[a-z0-9-]+$/),
  phone: z.string().min(10).max(15),
  email: z.string().email().optional(),
  type: z.enum(['SALON', 'BARBERSHOP', 'AESTHETICS', 'SPA', 'OTHER']).default('SALON'),
  ownerName: z.string().min(2).max(100),
  ownerPhone: z.string().min(10).max(15),
  ownerEmail: z.string().email(),
});

const generateProvisionalPasswordParamsSchema = z.object({
  businessId: z.string().cuid(),
  userId: z.string().cuid(),
});

const blockBusinessParamsSchema = z.object({
  businessId: z.string().cuid(),
});

const unblockBusinessParamsSchema = z.object({
  businessId: z.string().cuid(),
});

export class ManagerController {
  /**
   * List all businesses
   */
  async listBusinesses(req: Request, res: Response, next: NextFunction) {
    try {
      const { page, limit, status, search } = listBusinessesQuerySchema.parse(req.query);

      const result = await managerService.listBusinesses({ page, limit, status, search });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get business details
   */
  async getBusiness(req: Request, res: Response, next: NextFunction) {
    try {
      const { businessId } = getBusinessParamsSchema.parse(req.params);

      const business = await managerService.getBusiness(businessId);

      res.json({
        success: true,
        data: business,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Create a new business with owner
   */
  async createBusiness(req: Request, res: Response, next: NextFunction) {
    try {
      const input = createBusinessBodySchema.parse(req.body);

      const { business, ownerProvisionalPassword } = await managerService.createBusiness(input);

      res.status(201).json({
        success: true,
        data: {
          business,
          ownerProvisionalPassword, // Shown only once!
        },
        message: 'Estabelecimento criado com sucesso. Guarde a senha provisória do dono - ela não será mostrada novamente.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Generate provisional password for a user
   */
  async generateProvisionalPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { businessId, userId } = generateProvisionalPasswordParamsSchema.parse(req.params);

      const provisionalPassword = await managerService.generateProvisionalPassword(businessId, userId);

      res.json({
        success: true,
        data: {
          provisionalPassword, // Shown only once!
        },
        message: 'Senha provisória gerada. Entregue ao usuário - ela não será mostrada novamente.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Block a business
   */
  async blockBusiness(req: Request, res: Response, next: NextFunction) {
    try {
      const { businessId } = blockBusinessParamsSchema.parse(req.params);

      await managerService.blockBusiness(businessId);

      res.json({
        success: true,
        message: 'Estabelecimento bloqueado. Usuários não conseguirão fazer login.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Unblock a business
   */
  async unblockBusiness(req: Request, res: Response, next: NextFunction) {
    try {
      const { businessId } = unblockBusinessParamsSchema.parse(req.params);

      await managerService.unblockBusiness(businessId);

      res.json({
        success: true,
        message: 'Estabelecimento desbloqueado. Usuários podem fazer login normalmente.',
      });
    } catch (error) {
      next(error);
    }
  }
}

export const managerController = new ManagerController();