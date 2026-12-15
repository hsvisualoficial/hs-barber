/** Rotas públicas do link de agendamento. */
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { AppError } from '../../common/errors';
import { isDate, isTime } from '../agenda/agenda.time';
import { book, page, slots } from './booking.service';

/** O site repassa o endereço de quem está acessando; sem isso, todos dividiriam o mesmo limite. */
const visitor = (req: Request) => String(req.headers['x-cliente-ip'] || req.ip);
const limit = (max: number, windowMs: number) =>
  rateLimit({
    windowMs,
    max,
    keyGenerator: visitor,
    message: { success: false, error: { code: 'RATE_LIMIT', message: 'Muitas tentativas seguidas. Espere um pouco.' } },
  });

const id = z.string().max(40);
const date = z.string().refine(isDate, 'Escolha o dia');
const schema = z.object({
  services: z.array(id).min(1, 'Escolha o serviço').max(10),
  professional: id,
  date,
  time: z.string().refine(isTime, 'Escolha o horário'),
  name: z.string().trim().min(2, 'Escreva seu nome').max(60),
  phone: z.string().max(30),
  notes: z.string().trim().max(200).optional(),
});

type Handler = (req: Request) => Promise<unknown>;
const run = (handler: Handler) => async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ success: true, data: await handler(req) });
  } catch (error) {
    next(error instanceof z.ZodError ? new AppError(error.issues[0].message, 400) : error);
  }
};

const router: Router = Router();
router.use(limit(120, 60_000));

router.get('/:slug', run((req) => page(req.params.slug)));
router.get('/:slug/slots', run((req) => {
  const q = z.object({ date, services: z.string().max(450), professional: id }).parse(req.query);
  return slots(req.params.slug, { date: q.date, services: q.services.split(','), professional: q.professional });
}));
router.post('/:slug', limit(15, 3600_000), run((req) => book(req.params.slug, schema.parse(req.body))));

export { router as bookingRoutes };
