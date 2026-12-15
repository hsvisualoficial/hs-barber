/** Tela do WhatsApp (dono) e a página pública de confirmar ou cancelar. */
import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { prisma } from '../../config';
import { AppError } from '../../common/errors';
import { serviceNames } from '../../common/services';
import { dateOf, timeOf } from '../agenda/agenda.time';
import { bookingUrl } from '../booking/config';
import { connector } from './connector';
import { idOfToken, tokenMatches } from './link';
import { notifyChange } from './notify';
import { plan } from './planner';
import { remember, textFor } from './sender';
import { DEFAULTS, KINDS, Kind, templatesOf, typeOf } from './templates';

type Handler = (req: Request, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) =>
  fn(req, res)
    .then((data) => res.json({ success: true, data }))
    .catch(next);

async function businessOf(businessId: string) {
  const business = await prisma.business.findUnique({
    where: { id: businessId },
    select: { whatsappInstanceId: true, whatsappConnectedAt: true },
  });
  if (!business) throw new AppError('Estabelecimento não encontrado', 404);
  return business;
}

/** Deixa a fila em dia na hora, sem esperar o próximo minuto. */
async function replan(businessId: string) {
  const { whatsappConnectedAt } = await businessOf(businessId);
  if (whatsappConnectedAt) await plan(businessId, whatsappConnectedAt);
}

const router: Router = Router();

router.get('/connection', handle(async (req) => {
  const { businessId } = req.user!;
  const { whatsappInstanceId } = await businessOf(businessId);
  // Sem conexão criada ainda, basta saber se o programa de conexão responde.
  const status = await connector.state(whatsappInstanceId ?? `hs_${businessId}`);
  if (whatsappInstanceId) await remember(businessId, status.state === 'connected');
  return status;
}));

router.post('/connection/qrcode', handle(async (req) => {
  const { businessId } = req.user!;
  const { whatsappInstanceId } = await businessOf(businessId);
  const instance = whatsappInstanceId ?? `hs_${businessId}`;
  let qrcode: string;
  try {
    qrcode = await connector.qrcode(instance);
  } catch {
    throw new AppError('Não foi possível gerar o código agora. Tente de novo em instantes.', 503);
  }
  if (!whatsappInstanceId) {
    await prisma.business.update({ where: { id: businessId }, data: { whatsappInstanceId: instance } });
  }
  return { qrcode };
}));

router.delete('/connection', handle(async (req) => {
  const { businessId } = req.user!;
  const { whatsappInstanceId } = await businessOf(businessId);
  if (whatsappInstanceId) {
    try {
      await connector.logout(whatsappInstanceId);
    } catch {
      throw new AppError('Não foi possível desconectar agora. Tente de novo.', 503);
    }
    await remember(businessId, false);
  }
  return { state: 'disconnected' };
}));

async function listTemplates(businessId: string) {
  const saved = await templatesOf(businessId);
  const business = await prisma.business.findUnique({ where: { id: businessId }, select: { alertPhone: true } });
  return KINDS.map((kind) => ({
    ...(kind === 'owner' && { phone: business?.alertPhone ?? '' }),
    kind,
    name: DEFAULTS[kind].name,
    active: saved[kind].active,
    offsetMinutes: saved[kind].offsetMinutes,
    offsets: DEFAULTS[kind].offsets,
    content: saved[kind].content,
    defaultContent: DEFAULTS[kind].content,
  }));
}

router.get('/templates', handle((req) => listTemplates(req.user!.businessId)));

const templateSchema = z.object({
  active: z.boolean(),
  offsetMinutes: z.number().int().nullable().optional(),
  content: z.string().trim().min(1, 'Escreva a mensagem').max(1000, 'A mensagem passou de 1000 letras'),
  phone: z.string().max(30).optional(),
});

router.put('/templates/:kind', handle(async (req) => {
  const { businessId } = req.user!;
  const kind = req.params.kind as Kind;
  if (!KINDS.includes(kind)) throw new AppError('Mensagem não encontrada', 404);
  const parsed = templateSchema.safeParse(req.body);
  if (!parsed.success) throw new AppError(parsed.error.issues[0].message, 400);
  const data = parsed.data;
  const base = DEFAULTS[kind];
  if (kind === 'confirm' && !data.content.includes('{link}')) {
    throw new AppError('Deixe o {link} na mensagem: é por ele que o cliente confirma.', 400);
  }
  if (base.offsets.length && !base.offsets.includes(data.offsetMinutes ?? -1)) {
    throw new AppError('Escolha quando a mensagem deve sair', 400);
  }
  if (kind === 'owner' && data.phone !== undefined) {
    const digits = data.phone.replace(/\D/g, '');
    if (digits && (digits.length < 10 || digits.length > 13)) throw new AppError('Confira o número, com DDD', 400);
    if (!digits && data.active) throw new AppError('Informe o número que recebe o aviso', 400);
    await prisma.business.update({ where: { id: businessId }, data: { alertPhone: digits || null } });
  }
  const before = (await templatesOf(businessId))[kind];
  const values = {
    content: data.content,
    isActive: data.active,
    offsetMinutes: base.offsets.length ? data.offsetMinutes : null,
    activeSince: data.active && !before.active ? new Date() : before.activeSince,
  };
  await prisma.messageTemplate.upsert({
    where: { businessId_type: { businessId, type: typeOf(kind) } },
    create: { businessId, type: typeOf(kind), name: base.name, ...values },
    update: values,
  });
  // A hora de sair pode ter mudado: refaz o que ainda não saiu.
  if (base.offsets.length && values.offsetMinutes !== before.offsetMinutes) {
    await prisma.outboxMessage.deleteMany({ where: { businessId, kind, status: 'PENDING' } });
  }
  await replan(businessId);
  return listTemplates(businessId);
}));

const TABS = { next: ['PENDING', 'SENDING'], sent: ['SENT'], failed: ['FAILED'] } as const;

router.get('/outbox', handle(async (req) => {
  const { businessId } = req.user!;
  const tab = (String(req.query.tab) in TABS ? req.query.tab : 'next') as keyof typeof TABS;
  if (tab === 'next') await replan(businessId);
  const rows = await prisma.outboxMessage.findMany({
    where: { businessId, status: { in: [...TABS[tab]] } },
    include: { client: { select: { name: true } } },
    orderBy: tab === 'next' ? { scheduledFor: 'asc' } : { updatedAt: 'desc' },
    take: 50,
  });
  const templates = await templatesOf(businessId);
  return Promise.all(rows.map(async (m) => {
    let text = m.text;
    if (!text) {
      const preview = await textFor(m, templates[m.kind as Kind]);
      text = 'text' in preview ? preview.text : null;
    }
    return {
      id: m.id,
      kind: m.kind,
      name: DEFAULTS[m.kind as Kind]?.name ?? m.kind,
      clientName: m.client.name,
      when: m.sentAt ?? m.scheduledFor,
      status: m.status,
      error: m.error,
      text,
    };
  }));
}));

router.post('/outbox/:id/skip', handle(async (req) => {
  const { businessId } = req.user!;
  const { count } = await prisma.outboxMessage.updateMany({
    where: { id: req.params.id, businessId, status: 'PENDING' },
    data: { status: 'CANCELLED' },
  });
  if (!count) throw new AppError('Essa mensagem já saiu da fila', 409);
  return { id: req.params.id };
}));

router.post('/outbox/:id/retry', handle(async (req) => {
  const { businessId } = req.user!;
  const message = await prisma.outboxMessage.findFirst({ where: { id: req.params.id, businessId, status: 'FAILED' } });
  if (!message) throw new AppError('Mensagem não encontrada', 404);
  const content = await textFor(message, (await templatesOf(businessId))[message.kind as Kind]);
  if ('error' in content) throw new AppError(content.error, 409);
  await prisma.outboxMessage.updateMany({
    where: { id: message.id, businessId, status: 'FAILED' },
    data: { status: 'PENDING', scheduledFor: new Date(), error: null },
  });
  return { id: message.id };
}));

// ---------- Página pública ----------

const publicRouter: Router = Router();

async function linked(token: string) {
  const id = idOfToken(token);
  const a = id
    ? await prisma.appointment.findUnique({
        where: { id },
        include: {
          business: { select: { name: true, slug: true, status: true, settings: true } },
          client: { select: { name: true } },
          service: { select: { name: true } },
          professional: { select: { name: true, photo: { select: { data: true } } } },
        },
      })
    : null;
  if (!a || !tokenMatches(token, a.id, a.startTime)) {
    throw new AppError('Este link não vale mais. Fale com o estabelecimento.', 404);
  }
  return a;
}

async function view(a: Awaited<ReturnType<typeof linked>>) {
  const [year, month, day] = dateOf(a.startTime).split('-');
  return {
    business: a.business.name,
    client: a.client.name.trim().split(/\s+/)[0],
    service: await serviceNames(a.businessId, a.service.name, a.extraServiceIds),
    professional: a.professional.name.trim().split(/\s+/)[0],
    photo: a.professional.photo?.data ?? null,
    booking: bookingUrl(a.business) ? `/agendar/${a.business.slug}` : null,
    date: `${day}/${month}/${year}`,
    time: timeOf(a.startTime),
    status: a.status,
    open: ['PENDING', 'CONFIRMED'].includes(a.status) && a.startTime > new Date(),
  };
}

publicRouter.get('/confirm/:token', handle(async (req) => view(await linked(req.params.token))));

publicRouter.post('/confirm/:token', handle(async (req) => {
  const action = req.body?.action;
  if (action !== 'confirm' && action !== 'cancel') throw new AppError('Escolha confirmar ou cancelar', 400);
  const a = await linked(req.params.token);
  if (!(await view(a)).open) throw new AppError('Este horário não pode mais ser alterado por aqui.', 409);
  const { count } = await prisma.appointment.updateMany({
    where: { id: a.id, status: { in: ['PENDING', 'CONFIRMED'] } },
    data:
      action === 'confirm'
        ? { status: 'CONFIRMED', confirmedAt: new Date() }
        : { status: 'CANCELLED', cancellationReason: 'Cancelado pelo cliente no link' },
  });
  if (!count) throw new AppError('Este horário não pode mais ser alterado por aqui.', 409);
  if (action === 'cancel') await notifyChange(a.businessId, a.id, 'owner');
  return view(await linked(req.params.token));
}));

export { router as messagesRoutes, publicRouter as publicRoutes };
