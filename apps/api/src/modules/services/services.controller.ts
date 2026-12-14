import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { servicesService } from './services.service';

const createServiceSchema = z.object({
  name: z.string().min(2).max(100),
  description: z.string().max(500).optional(),
  duration: z.number().min(5).max(480), // 5 min to 8 hours
  price: z.number().min(0),
  professionalIds: z.array(z.string().cuid()).optional(),
  category: z.string().trim().max(40).nullable().optional(),
  returnDays: z.number().int().min(1).max(365).nullable().optional(),
  isActive: z.boolean().optional(),
  // Foto já reduzida no navegador (JPEG). null remove.
  photo: z.string().max(100_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/).nullable().optional(),
});

const updateServiceSchema = createServiceSchema.partial();

export class ServicesController {
  /**
   * Create new service
   */
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const businessId = req.user!.businessId;
      const { photo, ...data } = createServiceSchema.parse(req.body);
      const service = await servicesService.create({ businessId, ...data });
      if (photo) await servicesService.setPhoto(service.id, businessId, photo);

      res.status(201).json({
        success: true,
        data: service,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get all services
   */
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const businessId = req.user!.businessId;
      const { includeInactive } = req.query;
      const services = await servicesService.getAll(
        businessId,
        includeInactive === 'true'
      );

      res.json({
        success: true,
        data: services,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get service by ID
   */
  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const businessId = req.user!.businessId;
      const service = await servicesService.getById(id, businessId);

      res.json({
        success: true,
        data: service,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update service
   */
  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const businessId = req.user!.businessId;
      const { photo, ...data } = updateServiceSchema.parse(req.body);
      const service = await servicesService.update(id, businessId, data);
      if (photo !== undefined) await servicesService.setPhoto(id, businessId, photo);

      res.json({
        success: true,
        data: service,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete service
   */
  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const businessId = req.user!.businessId;
      await servicesService.delete(id, businessId);

      res.json({
        success: true,
        message: 'Serviço removido com sucesso',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get services by professional
   */
  async getByProfessional(req: Request, res: Response, next: NextFunction) {
    try {
      const { professionalId } = req.params;
      const services = await servicesService.getByProfessional(professionalId, req.user!.businessId);

      res.json({
        success: true,
        data: services,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const servicesController = new ServicesController();
