import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { cpfValido } from '../../common/documento';
import { clientsService } from './clients.service';
import { staffId } from '../../common/staff';
import { staffClients } from './clients.staff';

const createClientSchema = z.object({
  name: z.string().min(2).max(100),
  phone: z.string().min(10).max(15),
  email: z.string().email().nullable().optional(),
  birthDate: z.string().datetime().nullable().optional()
    .transform(val => val ? new Date(val) : val === null ? null : undefined),
  notes: z.string().max(1000).optional(),
  preferredProfessionalId: z.string().cuid().optional(),
  cpf: z.string().transform(v => v.replace(/\D/g, ''))
    .refine(v => !v || cpfValido(v), 'CPF inválido')
    .transform(v => v || null).nullable().optional(),
  instagram: z.string().trim().max(60).transform(v => v || null).nullable().optional(),
  address: z.object({
    cep: z.string().trim().max(9),
    rua: z.string().trim().max(120),
    numero: z.string().trim().max(20),
    complemento: z.string().trim().max(60),
    bairro: z.string().trim().max(80),
    cidade: z.string().trim().max(80),
    uf: z.string().trim().max(2),
  }).partial().nullable().optional(),
  blocked: z.boolean().optional(),
  blockReason: z.string().trim().max(200).transform(v => v || null).nullable().optional(),
  // Foto já reduzida no navegador (JPEG). null remove.
  photo: z.string().max(100_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/).nullable().optional(),
});

const updateClientSchema = createClientSchema.partial();

const filtersSchema = z.object({
  search: z.string().optional(),
  hasAppointments: z.enum(['true', 'false']).optional().transform(val =>
    val === 'true' ? true : val === 'false' ? false : undefined
  ),
  lastVisitAfter: z.string().datetime().optional().transform(val => val ? new Date(val) : undefined),
  lastVisitBefore: z.string().datetime().optional().transform(val => val ? new Date(val) : undefined),
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
});

export class ClientsController {
  /**
   * Create new client
   */
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const businessId = req.user!.businessId;
      const { photo, ...data } = createClientSchema.parse(req.body);
      await clientsService.ensurePhoneIsFree(businessId, data.phone);
      if (staffId(req)) {
        // Só nome e WhatsApp: o resto da ficha é do dono.
        const { id, name, phone } = await clientsService.createOrGet({ businessId, name: data.name, phone: data.phone });
        res.status(201).json({ success: true, data: { id, name, phone } });
        return;
      }
      const client = await clientsService.createOrGet({ businessId, ...data });
      if (photo) await clientsService.setPhoto(client.id, businessId, photo);

      res.status(201).json({
        success: true,
        data: client,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get all clients
   */
  async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const businessId = req.user!.businessId;
      const filters = filtersSchema.parse(req.query);
      const { page, limit, ...filterParams } = filters;
      const only = staffId(req);
      if (only) {
        const mine = await staffClients.list(businessId, only, filters.search, page, limit);
        res.json({
          success: true,
          data: mine.clients,
          pagination: { page, limit, total: mine.total, pages: Math.ceil(mine.total / limit) },
        });
        return;
      }

      const result = await clientsService.getAll(businessId, filterParams, page, limit);

      res.json({
        success: true,
        data: result.clients,
        pagination: {
          page,
          limit,
          total: result.total,
          pages: result.pages,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Números do topo da tela de clientes
   */
  async getSummary(req: Request, res: Response, next: NextFunction) {
    try {
      const data = await clientsService.getSummary(req.user!.businessId);
      res.json({ success: true, data });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get client by ID
   */
  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const only = staffId(req);
      const client = only
        ? await staffClients.get(req.user!.businessId, only, id)
        : await clientsService.getById(id, req.user!.businessId);

      res.json({
        success: true,
        data: client,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Update client
   */
  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      const { photo, ...data } = updateClientSchema.parse(req.body);
      const client = await clientsService.update(id, req.user!.businessId, data);
      if (photo !== undefined) await clientsService.setPhoto(id, req.user!.businessId, photo);

      res.json({
        success: true,
        data: client,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Delete client
   */
  async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const { id } = req.params;
      await clientsService.delete(id, req.user!.businessId);

      res.json({
        success: true,
        message: 'Cliente removido com sucesso',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get upcoming birthdays
   */
  async getUpcomingBirthdays(req: Request, res: Response, next: NextFunction) {
    try {
      const businessId = req.user!.businessId;
      const days = parseInt(req.query.days as string) || 7;

      const startDate = new Date();
      const endDate = new Date();
      endDate.setDate(endDate.getDate() + days);

      const clients = await clientsService.getUpcomingBirthdays(businessId, startDate, endDate);

      res.json({
        success: true,
        data: clients,
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get inactive clients
   */
  async getInactiveClients(req: Request, res: Response, next: NextFunction) {
    try {
      const businessId = req.user!.businessId;
      const days = parseInt(req.query.days as string) || 60;

      const clients = await clientsService.getInactiveClients(businessId, days);

      res.json({
        success: true,
        data: clients,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const clientsController = new ClientsController();
