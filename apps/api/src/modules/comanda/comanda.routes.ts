import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { ownerOnly } from '../../common/owner';
import { isStaff } from '../../common/staff';
import { isDate } from '../agenda/agenda.time';
import { comandaService, Viewer } from './comanda.service';
import { caixaService } from './caixa.service';
import { comissoesService } from './comissoes.service';
import { receberService } from './receber.service';
import { pagarService } from './pagar.service';
import { fluxoService } from './fluxo.service';

const id = z.string().cuid();
const preco = z.number().min(0.01).max(1_000_000);
const item = z.discriminatedUnion('kind', [
  z.object({ kind: z.enum(['SERVICE', 'PRODUCT']), refId: id, quantity: z.number().int().min(1).max(99).default(1) }),
  z.object({ kind: z.literal('CUSTOM'), name: z.string().trim().min(1).max(80), price: preco, quantity: z.number().int().min(1).max(99).default(1) }),
  z.object({ kind: z.literal('NEW_SERVICE'), name: z.string().trim().min(1).max(80), price: preco }),
  z.object({ kind: z.literal('NEW_PRODUCT'), name: z.string().trim().min(1).max(80), price: preco, stock: z.number().int().min(1).max(9999) }),
]);
const pay = z.object({
  payments: z
    .array(z.object({ formId: id, amount: z.number().positive().max(1_000_000), cashGiven: z.number().positive().max(1_000_000).optional() }))
    .min(1)
    .max(4),
  receipt: z.boolean().optional(),
});
const form = z.object({
  name: z.string().trim().min(2, 'Dê um nome').max(30),
  kind: z.enum(['CASH', 'PIX', 'DEBIT', 'CREDIT', 'PLAN', 'COURTESY', 'OTHER']).default('OTHER'),
  entersCash: z.boolean().default(true),
});
const formChange = z.object({
  name: z.string().trim().min(2).max(30).optional(),
  entersCash: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const quick = z.object({
  clientId: id.optional(),
  customerName: z.string().trim().max(60).optional(),
  professionalId: id.optional(),
});

const viewer = (req: Request): Viewer => ({ userId: req.user!.userId, owner: !isStaff(req.user!.role) });

type Handler = (businessId: string, req: Request, v: Viewer) => Promise<unknown>;
const run =
  (handler: Handler, code = 200) =>
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await handler(req.user!.businessId, req, viewer(req));
      res.status(code).json({ success: true, data });
    } catch (error) {
      next(error);
    }
  };

const router: Router = Router();

router.get('/forms', run((b, req) => comandaService.forms(b, req.query.all === '1')));
router.post('/forms', run(async (b, req) => { ownerOnly(req); return comandaService.addForm(b, form.parse(req.body)); }, 201));
router.put('/forms/:id', run(async (b, req) => { ownerOnly(req); return comandaService.changeForm(b, id.parse(req.params.id), formChange.parse(req.body)); }));

router.get('/catalog', run((b) => comandaService.catalog(b)));
// Caixa do dia (só dono/gestor). Fica antes de "/:id" para não ser confundido com uma conta.
const valor = z.number().min(0).max(1_000_000);
// Comissões: o dono vê todos e paga; o colaborador só consulta a própria.
router.get('/commissions', run((b, _req, v) => comissoesService.view(b, { userId: v.userId, owner: v.owner })));
router.get('/commissions/:professionalId', run((b, req, v) => comissoesService.entries(b, id.parse(req.params.professionalId), { userId: v.userId, owner: v.owner })));
router.post('/commissions/:professionalId/pay', run(async (b, req, v) => {
  ownerOnly(req);
  const { method } = z.object({ method: z.enum(['CASH', 'PIX', 'OTHER']) }).parse(req.body);
  return comissoesService.pay(b, v.userId, id.parse(req.params.professionalId), method);
}));
router.post('/commissions/payouts/:id/undo', run(async (b, req) => { ownerOnly(req); return comissoesService.undo(b, id.parse(req.params.id)); }));
// Contas a receber e a pagar (só dono/gestor): o mesmo formato, mudam só as palavras.
const lancamento = z.object({
  description: z.string().trim().min(2, 'Diga do que se trata').max(60),
  payer: z.string().trim().max(60).optional(),
  amount: preco,
  dueDate: z.string().refine(isDate, 'Data inválida'),
  repeat: z.boolean().optional(),
});
for (const [rota, svc, fazer] of [['receivables', receberService, 'receive'], ['payables', pagarService, 'pay']] as const) {
  router.get(`/${rota}`, run(async (b, req) => { ownerOnly(req); return svc.view(b); }));
  router.post(`/${rota}`, run(async (b, req) => { ownerOnly(req); return svc.create(b, req.user!.userId, lancamento.parse(req.body)); }, 201));
  router.post(`/${rota}/:id/${fazer}`, run(async (b, req) => { ownerOnly(req); return svc.finish(b, req.user!.userId, id.parse(req.params.id)); }));
  router.post(`/${rota}/:id/undo`, run(async (b, req) => { ownerOnly(req); return svc.undo(b, id.parse(req.params.id)); }));
  router.delete(`/${rota}/:id`, run(async (b, req) => { ownerOnly(req); return svc.remove(b, id.parse(req.params.id)); }));
}
router.get('/cash-flow', run(async (b, req) => { ownerOnly(req); const m = req.query.month; return fluxoService.month(b, typeof m === 'string' ? m : undefined); }));
router.get('/cash', run(async (b, req) => { ownerOnly(req); const d = req.query.date; return caixaService.view(b, typeof d === 'string' && isDate(d) ? d : undefined); }));
router.post('/cash/open', run(async (b, req) => { ownerOnly(req); return caixaService.open(b, req.user!.userId, z.object({ opening: valor }).parse(req.body).opening); }, 201));
router.post('/cash/move', run(async (b, req) => {
  ownerOnly(req);
  const m = z.object({ type: z.enum(['SANGRIA', 'SUPRIMENTO']), amount: valor.refine((n) => n > 0, 'Informe o valor'), reason: z.string().trim().min(2).max(60) }).parse(req.body);
  return caixaService.move(b, req.user!.userId, m.type, m.amount, m.reason);
}, 201));
router.delete('/cash/move/:id', run(async (b, req) => { ownerOnly(req); return caixaService.removeMove(b, id.parse(req.params.id)); }));
router.post('/cash/close', run(async (b, req) => {
  ownerOnly(req);
  const m = z.object({ counted: valor, notes: z.string().trim().max(200).optional() }).parse(req.body);
  return caixaService.close(b, req.user!.userId, m.counted, m.notes);
}));
router.post('/cash/reopen', run(async (b, req) => { ownerOnly(req); return caixaService.reopen(b); }));
router.get('/', run((b, req, v) => {
  const status = req.query.status === 'PAID' ? 'PAID' : req.query.status === 'ALL' ? 'ALL' : 'OPEN';
  const date = typeof req.query.date === 'string' && isDate(req.query.date) ? req.query.date : undefined;
  // Dia em horário de Brasília (UTC-3).
  const day = date ? { from: new Date(`${date}T00:00:00-03:00`), to: new Date(new Date(`${date}T00:00:00-03:00`).getTime() + 86400000) } : undefined;
  return comandaService.list(b, v, status, day);
}));
router.post('/quick', run((b, req, v) => comandaService.openQuick(b, v, quick.parse(req.body ?? {})), 201));
router.post('/open/:appointmentId', run((b, req, v) => comandaService.openFor(b, id.parse(req.params.appointmentId), v)));
router.get('/:id', run((b, req, v) => comandaService.view(b, id.parse(req.params.id), v)));
router.post('/:id/items', run((b, req, v) => comandaService.addItem(b, id.parse(req.params.id), v, item.parse(req.body))));
router.delete('/:id/items/:itemId', run((b, req, v) => comandaService.removeItem(b, id.parse(req.params.id), v, id.parse(req.params.itemId))));
router.put('/:id/discount', run((b, req, v) =>
  comandaService.setDiscount(b, id.parse(req.params.id), v, z.object({ value: z.number().min(0).max(1_000_000) }).parse(req.body).value)));
router.post('/:id/pay', run((b, req, v) => {
  const body = pay.parse(req.body);
  return comandaService.pay(b, id.parse(req.params.id), v, body.payments, body.receipt === true);
}));
router.post('/:id/return', run((b, req, v) =>
  comandaService.markReturn(b, id.parse(req.params.id), v, z.union([
    z.object({ days: z.number().int().min(1).max(365) }),
    z.object({ date: z.string().refine(isDate, 'Data inválida') }),
  ]).parse(req.body))));
router.post('/:id/refund', run((b, req, v) => comandaService.refund(b, id.parse(req.params.id), v, z.object({ reason: z.string().max(200).optional() }).parse(req.body ?? {}).reason)));
router.post('/:id/receipt', run((b, req, v) => comandaService.sendReceipt(b, id.parse(req.params.id), v)));

export { router as comandaRoutes };
