import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ownerOnly } from '../../common/owner';
import { staffId } from '../../common/staff';
import { agendaService } from './agenda.service';
import { isDate, isTime } from './agenda.time';

const date = z.string().refine(isDate, 'Data inválida');
const time = z.string().refine(isTime, 'Horário inválido');

const appointment = z.object({
  clientId: z.string().cuid().nullable().optional(),
  walkInName: z.string().trim().max(60).nullable().optional(),
  professionalId: z.string().cuid(),
  serviceIds: z.array(z.string().cuid()).min(1, 'Escolha o serviço').max(10),
  date,
  time,
  notes: z.string().trim().max(500).optional(),
});

const change = z.object({
  professionalId: z.string().cuid().optional(),
  serviceIds: z.array(z.string().cuid()).min(1).max(10).optional(),
  date: date.optional(),
  time: time.optional(),
  notes: z.string().trim().max(500).optional(),
});

const status = z.object({
  status: z.enum(['CONFIRMED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']),
  reason: z.string().trim().max(200).optional(),
});

const free = z.object({
  date,
  professionalId: z.string().cuid(),
  duration: z.coerce.number().int().min(5).max(600),
  ignoreId: z.string().cuid().optional(),
});

const block = z
  .object({
    professionalId: z.string().cuid().nullable(),
    date,
    startTime: time,
    endTime: time,
    reason: z.string().trim().min(2).max(60),
    weekly: z.boolean(),
  })
  .refine((b) => b.startTime < b.endTime, 'O fim precisa ser depois do começo');

const hours = z
  .object({
    week: z
      .array(
        z
          .object({
            day: z.enum(['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY']),
            open: z.boolean(),
            startTime: time,
            endTime: time,
          })
          .refine((d) => !d.open || d.startTime < d.endTime, 'O fechamento precisa ser depois da abertura')
      )
      .length(7)
      .refine((w) => new Set(w.map((d) => d.day)).size === 7, 'Dia repetido')
      .refine((w) => w.some((d) => d.open), 'Marque pelo menos um dia aberto'),
    breakStart: time.nullable(),
    breakEnd: time.nullable(),
  })
  .refine((h) => !h.breakStart === !h.breakEnd, 'Preencha o começo e o fim do almoço')
  .refine((h) => !h.breakStart || h.breakStart < h.breakEnd!, 'O fim do almoço precisa ser depois do começo');

type Handler = (businessId: string, req: Request) => Promise<unknown>;

const run =
  (handler: Handler, code = 200) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await handler(req.user!.businessId, req);
      res.status(code).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

const router: Router = Router();

router.get('/', run((b, req) => agendaService.day(b, date.parse(req.query.date), staffId(req))));
router.get('/free', run((b, req) => agendaService.free(b, free.parse(req.query), staffId(req))));
router.post('/appointments', run((b, req) => agendaService.create(b, appointment.parse(req.body), staffId(req)), 201));
router.put('/appointments/:id', run((b, req) => agendaService.update(b, req.params.id, change.parse(req.body), staffId(req))));
router.post(
  '/appointments/:id/status',
  run((b, req) => agendaService.setStatus(b, req.params.id, status.parse(req.body), staffId(req)))
);
router.post('/blocks', run((b, req) => agendaService.addBlock(b, block.parse(req.body)), 201));
router.delete('/blocks/:id', run((b, req) => agendaService.removeBlock(b, req.params.id)));
router.get('/hours', run((b) => agendaService.getHours(b)));
router.put(
  '/hours',
  run((b, req) => {
    ownerOnly(req);
    return agendaService.setHours(b, hours.parse(req.body));
  })
);

export { router as agendaRoutes };
