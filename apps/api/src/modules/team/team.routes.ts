import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { teamService } from './team.service';
import { ownerOnly } from '../../common/owner';

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().min(10).max(15),
  commission: z.number().min(0).max(100).nullable().optional(),
  serviceIds: z.array(z.string().cuid()).optional(),
  isActive: z.boolean().optional(),
  // Foto já reduzida no navegador (JPEG). null remove.
  photo: z.string().max(100_000).regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/).nullable().optional(),
});
const updateSchema = createSchema.partial();

type Handler = (req: Request) => Promise<unknown>;
const responder = (handler: Handler, status = 200) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(status).json({ success: true, data: await handler(req) });
    } catch (error) {
      next(error);
    }
  };

const router: Router = Router();

router.get('/', responder((req) => teamService.list(req.user!.businessId)));
router.post('/', responder((req) => teamService.create(req.user!.businessId, createSchema.parse(req.body)), 201));
router.put('/:id', responder((req) => teamService.update(req.params.id, req.user!.businessId, updateSchema.parse(req.body))));

// Acesso do colaborador ao sistema: só o dono libera ou tira.
const access = z.object({ email: z.string().trim().toLowerCase().email('E-mail inválido').max(120) });
router.post('/:id/access', responder((req) => {
  ownerOnly(req);
  return teamService.grantAccess(req.params.id, req.user!.businessId, access.parse(req.body).email);
}, 201));
router.delete('/:id/access', responder((req) => {
  ownerOnly(req);
  return teamService.removeAccess(req.params.id, req.user!.businessId);
}));

export { router as teamRoutes };
