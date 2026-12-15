/** Comanda: a conta do atendimento. Serviços, produtos, desconto, pagamento dividido e comissão. */
import { PaymentFormKind, PaymentMethod, Prisma } from '@prisma/client';
import { prisma } from '../../config';
import { AppError } from '../../common/errors';
import { appointmentScope, requireClient, requireProfessional } from '../../common/tenant';
import { assertNotBlocked } from '../../common/blocked';
import { WALKIN_NAME, WALKIN_PHONE } from '../../common/walkin';
import { agendaService } from '../agenda/agenda.service';
import { clientsService } from '../clients/clients.service';
import { bookingUrl } from '../booking/config';
import { brDay } from './caixa.service';
import { templatesOf } from '../messages/templates';
import { validReturns } from '../messages/planner';

const cents = (v: unknown) => Math.round(Number(v) * 100);
const money = (c: number) => c / 100;
export const brl = (c: number) => `R$ ${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;

const DEFAULT_FORMS: Array<{ name: string; kind: PaymentFormKind; entersCash: boolean }> = [
  { name: 'Dinheiro', kind: 'CASH', entersCash: true },
  { name: 'Pix', kind: 'PIX', entersCash: true },
  { name: 'Débito', kind: 'DEBIT', entersCash: true },
  { name: 'Crédito', kind: 'CREDIT', entersCash: true },
  { name: 'Assinatura / Clube', kind: 'PLAN', entersCash: false },
  { name: 'Cortesia / Parceria', kind: 'COURTESY', entersCash: false },
];

const METHOD: Record<PaymentFormKind, PaymentMethod> = {
  CASH: 'CASH', PIX: 'PIX', DEBIT: 'DEBIT_CARD', CREDIT: 'CREDIT_CARD', PLAN: 'OTHER', COURTESY: 'OTHER', OTHER: 'OTHER',
};
const CASH_FIELD: Record<PaymentMethod, string> = {
  CASH: 'cashTotal', PIX: 'pixTotal', CREDIT_CARD: 'creditTotal', DEBIT_CARD: 'debitTotal', OTHER: 'otherTotal',
};

export interface Viewer { userId: string; owner: boolean }

const include = { items: { orderBy: { createdAt: 'asc' as const } }, payments: { orderBy: { createdAt: 'asc' as const } } };

class ComandaService {
  // ---------- formas de pagamento ----------
  async forms(businessId: string, all = false) {
    const count = await prisma.paymentForm.count({ where: { businessId } });
    if (!count) {
      await prisma.paymentForm.createMany({
        data: DEFAULT_FORMS.map((f, i) => ({ ...f, businessId, sortOrder: i })),
        skipDuplicates: true,
      });
    }
    return prisma.paymentForm.findMany({
      where: { businessId, ...(all ? {} : { isActive: true }) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async addForm(businessId: string, data: { name: string; kind: PaymentFormKind; entersCash: boolean }) {
    await this.forms(businessId);
    const last = await prisma.paymentForm.aggregate({ where: { businessId }, _max: { sortOrder: true } });
    try {
      return await prisma.paymentForm.create({
        data: { businessId, ...data, sortOrder: (last._max.sortOrder ?? 0) + 1 },
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw new AppError('Já existe uma forma com esse nome', 409);
      throw e;
    }
  }

  async changeForm(businessId: string, id: string, data: { name?: string; entersCash?: boolean; isActive?: boolean }) {
    const { count } = await prisma.paymentForm.updateMany({ where: { id, businessId }, data });
    if (!count) throw new AppError('Forma de pagamento não encontrada', 404);
    return { id };
  }

  // ---------- catálogo (o que dá para somar na conta) ----------
  async catalog(businessId: string) {
    const [services, products] = await Promise.all([
      prisma.service.findMany({
        where: { businessId, isActive: true }, orderBy: { name: 'asc' },
        select: { id: true, name: true, price: true, duration: true },
      }),
      prisma.product.findMany({
        where: { businessId, isActive: true, salePrice: { not: null } }, orderBy: { name: 'asc' },
        select: { id: true, name: true, salePrice: true, currentStock: true, imageUrl: true },
      }),
    ]);
    return {
      services: services.map((s) => ({ id: s.id, name: s.name, price: Number(s.price), duration: s.duration })),
      products: products.map((p) => ({ id: p.id, name: p.name, price: Number(p.salePrice), stock: Number(p.currentStock), imageUrl: p.imageUrl })),
    };
  }

  // ---------- abrir / ler ----------
  private async load(businessId: string, id: string, viewer: Viewer) {
    const row = await prisma.comanda.findFirst({
      where: { id, businessId, ...(viewer.owner ? {} : { professionalId: viewer.userId }) },
      include,
    });
    if (!row) throw new AppError('Comanda não encontrada', 404);
    return row;
  }

  /** Abre a comanda do horário (ou devolve a que já existe), já preenchida com os serviços. */
  async openFor(businessId: string, appointmentId: string, viewer: Viewer) {
    const found = await prisma.comanda.findFirst({ where: { businessId, appointmentId }, select: { id: true, professionalId: true } });
    if (found) {
      if (!viewer.owner && found.professionalId !== viewer.userId) throw new AppError('Comanda não encontrada', 404);
      return this.view(businessId, found.id, viewer);
    }
    const a = await prisma.appointment.findFirst({
      where: { id: appointmentId, ...appointmentScope(businessId), ...(viewer.owner ? {} : { professionalId: viewer.userId }) },
      select: { id: true, clientId: true, professionalId: true, serviceId: true, extraServiceIds: true, price: true, status: true },
    });
    if (!a) throw new AppError('Horário não encontrado', 404);
    if (a.status === 'CANCELLED' || a.status === 'NO_SHOW') throw new AppError('Este horário não foi atendido', 409);

    const ids = [a.serviceId, ...a.extraServiceIds];
    const rows = await prisma.service.findMany({ where: { businessId, id: { in: ids } } });
    const services = ids.map((id) => rows.find((r) => r.id === id)).filter((s): s is NonNullable<typeof s> => !!s);
    let sum = services.reduce((t, s) => t + cents(s.price), 0);
    // Valor combinado na agenda: abaixo da tabela vira desconto; acima, vai no primeiro serviço.
    const agreed = a.price == null ? null : cents(a.price);
    let discount = 0;
    const bump = agreed != null && agreed > sum ? agreed - sum : 0;
    if (agreed != null && agreed < sum) discount = sum - agreed;
    sum += bump;

    try {
      const created = await prisma.comanda.create({
        data: {
          businessId, appointmentId, clientId: a.clientId, professionalId: a.professionalId,
          discount: money(discount), total: money(sum - discount),
          items: {
            create: services.map((s, i) => {
              const unit = cents(s.price) + (i === 0 ? bump : 0);
              return {
                businessId, kind: 'SERVICE' as const, serviceId: s.id, name: s.name,
                quantity: 1, unitPrice: money(unit), total: money(unit),
              };
            }),
          },
        },
        select: { id: true },
      });
      return this.view(businessId, created.id, viewer);
    } catch (e) {
      // Duas telas abrindo ao mesmo tempo: a segunda lê a que a primeira criou.
      if ((e as { code?: string }).code === 'P2002') {
        const again = await prisma.comanda.findFirst({ where: { businessId, appointmentId }, select: { id: true } });
        if (again) return this.view(businessId, again.id, viewer);
      }
      throw e;
    }
  }

  /** Venda rápida: conta aberta na hora, sem horário na agenda. Cliente é opcional. */
  async openQuick(
    businessId: string, viewer: Viewer,
    data: { clientId?: string; customerName?: string; professionalId?: string },
  ) {
    const professionalId = viewer.owner && data.professionalId ? data.professionalId : viewer.userId;
    await requireProfessional(businessId, professionalId);
    let clientId = data.clientId;
    if (clientId) {
      await requireClient(businessId, clientId);
      await assertNotBlocked(businessId, clientId);
    } else {
      const avulso = await prisma.client.findFirst({ where: { businessId, phone: WALKIN_PHONE }, select: { id: true } });
      clientId = avulso?.id ?? (await prisma.client.create({
        data: { businessId, name: WALKIN_NAME, phone: WALKIN_PHONE }, select: { id: true },
      })).id;
    }
    const created = await prisma.comanda.create({
      data: { businessId, clientId, professionalId, customerName: data.clientId ? null : data.customerName?.trim() || null },
      select: { id: true },
    });
    return this.view(businessId, created.id, viewer);
  }

  private async retotal(tx: Prisma.TransactionClient, businessId: string, id: string) {
    const items = await tx.comandaItem.findMany({ where: { comandaId: id, businessId } });
    const sub = items.reduce((t, i) => t + cents(i.total), 0);
    const c = await tx.comanda.findFirst({ where: { id, businessId }, select: { discount: true } });
    const discount = Math.min(cents(c?.discount ?? 0), sub);
    await tx.comanda.updateMany({ where: { id, businessId }, data: { discount: money(discount), total: money(sub - discount) } });
  }

  private async openOne(businessId: string, id: string, viewer: Viewer) {
    const c = await this.load(businessId, id, viewer);
    if (c.status !== 'OPEN') throw new AppError('Esta comanda já foi encerrada', 409);
    return c;
  }

  async addItem(
    businessId: string, id: string, viewer: Viewer,
    data:
      | { kind: 'SERVICE' | 'PRODUCT'; refId: string; quantity: number }
      | { kind: 'CUSTOM'; name: string; price: number; quantity: number }
      | { kind: 'NEW_SERVICE'; name: string; price: number }
      | { kind: 'NEW_PRODUCT'; name: string; price: number; stock: number }
  ) {
    await this.openOne(businessId, id, viewer);
    if (data.kind === 'CUSTOM') {
      // Item avulso: entra no total como serviço sem cadastro (sem estoque e sem comissão).
      const name = data.name.trim();
      if (!name) throw new AppError('Diga o que está sendo cobrado', 400);
      await prisma.$transaction(async (tx) => {
        await tx.comandaItem.create({
          data: {
            businessId, comandaId: id, kind: 'SERVICE', serviceId: null, name,
            quantity: data.quantity, unitPrice: money(cents(data.price)), total: money(cents(data.price) * data.quantity),
          },
        });
        await this.retotal(tx, businessId, id);
      });
      return this.view(businessId, id, viewer);
    }
    if (data.kind === 'NEW_SERVICE' || data.kind === 'NEW_PRODUCT') {
      if (!viewer.owner) throw new AppError('Só o gestor cadastra na hora', 403);
      const name = data.name.trim();
      if (!name) throw new AppError('Diga o nome', 400);
      await prisma.$transaction(async (tx) => {
        if (data.kind === 'NEW_SERVICE') {
          if (await tx.service.findFirst({ where: { businessId, name: { equals: name, mode: 'insensitive' } }, select: { id: true } })) {
            throw new AppError('Já existe um serviço com este nome', 409);
          }
          const s = await tx.service.create({ data: { businessId, name, duration: 30, price: money(cents(data.price)), isActive: true } });
          await tx.comandaItem.create({
            data: { businessId, comandaId: id, kind: 'SERVICE', serviceId: s.id, name: s.name, quantity: 1, unitPrice: s.price, total: s.price },
          });
        } else {
          const p = await tx.product.create({
            data: {
              businessId, name, category: 'RESALE', costPrice: 0, salePrice: money(cents(data.price)),
              currentStock: data.stock, minStock: 0, unit: 'un',
            },
          });
          if (data.stock > 0) {
            await tx.stockMovement.create({
              data: {
                businessId, productId: p.id, type: 'PURCHASE', quantity: data.stock, previousStock: 0, newStock: data.stock,
                userId: viewer.userId, notes: 'Cadastrado na hora da venda',
              },
            });
          }
          await tx.comandaItem.create({
            data: { businessId, comandaId: id, kind: 'PRODUCT', productId: p.id, name: p.name, quantity: 1, unitPrice: p.salePrice!, total: p.salePrice! },
          });
        }
        await this.retotal(tx, businessId, id);
      }).catch((e) => {
        if ((e as { code?: string }).code === 'P2002') throw new AppError('Já existe um item com esse nome', 409);
        throw e;
      });
      return this.view(businessId, id, viewer);
    }
    if (data.kind === 'SERVICE') {
      const s = await prisma.service.findFirst({ where: { id: data.refId, businessId, isActive: true } });
      if (!s) throw new AppError('Serviço não encontrado', 404);
      await prisma.$transaction(async (tx) => {
        await tx.comandaItem.create({
          data: {
            businessId, comandaId: id, kind: 'SERVICE', serviceId: s.id, name: s.name,
            quantity: data.quantity, unitPrice: s.price, total: money(cents(s.price) * data.quantity),
          },
        });
        await this.retotal(tx, businessId, id);
      });
    } else {
      const p = await prisma.product.findFirst({ where: { id: data.refId, businessId, isActive: true } });
      if (!p || p.salePrice == null) throw new AppError('Produto não encontrado', 404);
      const used = await prisma.comandaItem.aggregate({
        where: { comandaId: id, businessId, productId: p.id }, _sum: { quantity: true },
      });
      if (Number(p.currentStock) < (used._sum.quantity ?? 0) + data.quantity) {
        throw new AppError(`Estoque insuficiente de ${p.name}`, 409);
      }
      await prisma.$transaction(async (tx) => {
        await tx.comandaItem.create({
          data: {
            businessId, comandaId: id, kind: 'PRODUCT', productId: p.id, name: p.name,
            quantity: data.quantity, unitPrice: p.salePrice!, total: money(cents(p.salePrice) * data.quantity),
          },
        });
        await this.retotal(tx, businessId, id);
      });
    }
    return this.view(businessId, id, viewer);
  }

  async removeItem(businessId: string, id: string, viewer: Viewer, itemId: string) {
    await this.openOne(businessId, id, viewer);
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.comandaItem.deleteMany({ where: { id: itemId, comandaId: id, businessId } });
      if (!count) throw new AppError('Item não encontrado', 404);
      await this.retotal(tx, businessId, id);
    });
    return this.view(businessId, id, viewer);
  }

  async setDiscount(businessId: string, id: string, viewer: Viewer, value: number) {
    const c = await this.openOne(businessId, id, viewer);
    const sub = c.items.reduce((t, i) => t + cents(i.total), 0);
    if (cents(value) > sub) throw new AppError('O desconto não pode ser maior que o total', 400);
    await prisma.$transaction(async (tx) => {
      await tx.comanda.updateMany({ where: { id, businessId }, data: { discount: value } });
      await this.retotal(tx, businessId, id);
    });
    return this.view(businessId, id, viewer);
  }

  // ---------- comissão ----------
  /** Comissão de cada item, já descontada a parte proporcional do desconto da conta. */
  private async commission(
    businessId: string, professionalId: string,
    items: Array<{ kind: string; serviceId: string | null; productId: string | null; quantity: number; total: unknown }>,
    discountCents: number
  ) {
    const [pro, defaults, specific, products] = await Promise.all([
      prisma.user.findFirst({ where: { id: professionalId, businessId }, select: { commission: true } }),
      prisma.commissionConfig.findFirst({ where: { businessId, professionalId, serviceId: null } }),
      prisma.commissionConfig.findMany({ where: { businessId, professionalId, serviceId: { not: null } } }),
      prisma.product.findMany({
        where: { businessId, id: { in: items.flatMap((i) => (i.productId ? [i.productId] : [])) } },
        select: { id: true, commissionRate: true },
      }),
    ]);
    const sub = items.reduce((t, i) => t + cents(i.total), 0);
    let svcBase = 0, svcCom = 0, prodBase = 0, prodCom = 0;
    for (const i of items) {
      const gross = cents(i.total);
      const base = sub ? gross - Math.round((gross * discountCents) / sub) : gross;
      if (i.kind === 'SERVICE' && !i.serviceId) {
        continue; // item avulso: não gera comissão e fica fora da base
      } else if (i.kind === 'SERVICE') {
        const cfg = specific.find((c) => c.serviceId === i.serviceId) ?? defaults;
        svcBase += base;
        svcCom += cfg?.fixedAmount != null
          ? Math.min(base, cents(cfg.fixedAmount) * i.quantity)
          : Math.round((base * Number(cfg?.rate ?? pro?.commission ?? 50)) / 100);
      } else {
        const rate = Number(products.find((p) => p.id === i.productId)?.commissionRate ?? 0);
        prodBase += base;
        prodCom += Math.round((base * rate) / 100);
      }
    }
    const pct = (com: number, base: number) => (base ? Math.round((com / base) * 10000) / 100 : 0);
    return {
      services: { base: svcBase, amount: svcCom, rate: pct(svcCom, svcBase) },
      products: { base: prodBase, amount: prodCom, rate: pct(prodCom, prodBase) },
      total: svcCom + prodCom,
    };
  }

  // ---------- ver ----------
  async view(businessId: string, id: string, viewer: Viewer) {
    const c = await this.load(businessId, id, viewer);
    const [appointment, client, pro] = await Promise.all([
      c.appointmentId
        ? prisma.appointment.findFirst({ where: { id: c.appointmentId, businessId }, select: { startTime: true, status: true, walkInName: true } })
        : null,
      prisma.client.findFirst({ where: { id: c.clientId, businessId }, select: { id: true, name: true, phone: true } }),
      prisma.user.findFirst({ where: { id: c.professionalId, businessId }, select: { id: true, name: true } }),
    ]);
    const walk = appointment;
    const sub = c.items.reduce((t, i) => t + cents(i.total), 0);
    const total = cents(c.total);
    const paid = c.payments.reduce((t, p) => t + cents(p.amount), 0);
    const com = await this.commission(businessId, c.professionalId, c.items, cents(c.discount));
    const days = await this.returnDaysFor(businessId, c.items);
    // Para remarcar o cliente: serviços da conta (os avulsos e produtos ficam de fora) e o tempo somado.
    const svcIds = [...new Set(c.items.flatMap((i) => (i.serviceId ? [i.serviceId] : [])))];
    const svcRows = svcIds.length ? await prisma.service.findMany({ where: { businessId, id: { in: svcIds } }, select: { id: true, duration: true } }) : [];
    // 'on' = o WhatsApp avisa sozinho no dia; 'off' = aviso desligado; null = sem retorno ou o cliente já marcou.
    let returnMessage: 'on' | 'off' | null = null;
    if (c.returnAt && (await validReturns(businessId, [c.id])).length) {
      returnMessage = (await templatesOf(businessId)).return.active ? 'on' : 'off';
    }
    return {
      id: c.id,
      // O aviso de retorno pelo WhatsApp está ligado? (a tela diz ao gestor o que vai acontecer)
      returnMessage,
      rebook: svcRows.length ? { serviceIds: svcRows.map((r) => r.id), duration: svcRows.reduce((t, r) => t + r.duration, 0) } : null,
      status: c.status,
      appointmentId: c.appointmentId,
      quick: !c.appointmentId,
      startTime: appointment?.startTime ?? c.createdAt,
      client: client && { id: client.id, name: c.customerName || walk?.walkInName || client.name, hasPhone: client.phone !== WALKIN_PHONE },
      professional: pro,
      items: c.items.map((i) => ({
        id: i.id, kind: i.kind, custom: i.kind === 'SERVICE' && !i.serviceId, name: i.name, quantity: i.quantity,
        unitPrice: Number(i.unitPrice), total: Number(i.total),
      })),
      subtotal: money(sub),
      discount: Number(c.discount),
      total: money(total),
      payments: c.payments.map((p) => ({
        id: p.id, formName: p.formName, kind: p.kind, amount: Number(p.amount),
        cashGiven: p.cashGiven == null ? null : Number(p.cashGiven),
        change: p.cashGiven == null ? null : money(Math.max(0, cents(p.cashGiven) - cents(p.amount))),
      })),
      remaining: money(Math.max(0, total - paid)),
      paidAt: c.paidAt,
      returnAt: c.returnAt,
      suggestedReturnDays: days,
      // Dono vê tudo; colaborador vê só a comissão dele (e só nas comandas dele).
      commission: {
        services: { rate: com.services.rate, amount: money(com.services.amount) },
        products: { rate: com.products.rate, amount: money(com.products.amount) },
        total: money(com.total),
        business: viewer.owner ? money(total - com.total) : null,
      },
    };
  }

  private async returnDaysFor(businessId: string, items: Array<{ serviceId: string | null }>) {
    const ids = items.flatMap((i) => (i.serviceId ? [i.serviceId] : []));
    const rows = ids.length
      ? await prisma.service.findMany({ where: { businessId, id: { in: ids } }, select: { returnDays: true } })
      : [];
    const days = rows.flatMap((r) => (r.returnDays ? [r.returnDays] : []));
    return days.length ? Math.min(...days) : 30;
  }

  // ---------- lista ----------
  async list(businessId: string, viewer: Viewer, status: 'OPEN' | 'PAID' | 'ALL', day?: { from: Date; to: Date }) {
    const rows = await prisma.comanda.findMany({
      where: {
        businessId, ...(status === 'ALL' ? {} : { status }),
        ...(viewer.owner ? {} : { professionalId: viewer.userId }),
        ...(day ? (status === 'PAID' ? { paidAt: { gte: day.from, lt: day.to } } : { createdAt: { gte: day.from, lt: day.to } }) : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { items: { select: { name: true } } },
    });
    const clients = await prisma.client.findMany({
      where: { businessId, id: { in: rows.map((r) => r.clientId) } }, select: { id: true, name: true },
    });
    const apps = await prisma.appointment.findMany({
      where: { businessId, id: { in: rows.flatMap((r) => (r.appointmentId ? [r.appointmentId] : [])) } }, select: { id: true, walkInName: true, startTime: true },
    });
    return rows.map((r) => {
      const a = apps.find((x) => x.id === r.appointmentId);
      return {
        id: r.id, appointmentId: r.appointmentId, quick: !r.appointmentId, status: r.status, total: Number(r.total), paidAt: r.paidAt,
        startTime: a?.startTime ?? r.createdAt,
        client: r.customerName || a?.walkInName || clients.find((c) => c.id === r.clientId)?.name || 'Cliente',
        summary: r.items.map((i) => i.name).join(', '),
      };
    });
  }

  // ---------- receber ----------
  async pay(
    businessId: string, id: string, viewer: Viewer,
    parts: Array<{ formId: string; amount: number; cashGiven?: number }>,
    receipt = false
  ) {
    const c = await this.openOne(businessId, id, viewer);
    if (!c.items.length) throw new AppError('A comanda está vazia', 400);
    const total = cents(c.total);
    const forms = await prisma.paymentForm.findMany({ where: { businessId, id: { in: parts.map((p) => p.formId) }, isActive: true } });
    const lines = parts.map((p) => {
      const f = forms.find((x) => x.id === p.formId);
      if (!f) throw new AppError('Forma de pagamento inválida', 400);
      if (p.cashGiven != null && cents(p.cashGiven) < cents(p.amount)) throw new AppError('O valor entregue é menor que o valor cobrado', 400);
      return { f, amount: cents(p.amount), cashGiven: p.cashGiven };
    });
    if (lines.reduce((t, l) => t + l.amount, 0) !== total) {
      throw new AppError('A soma dos pagamentos precisa ser igual ao total da comanda', 400);
    }

    const appt = c.appointmentId
      ? await prisma.appointment.findFirst({
        where: { id: c.appointmentId, ...appointmentScope(businessId) }, select: { status: true, serviceId: true },
      })
      : null;
    if (c.appointmentId) {
      if (!appt) throw new AppError('Horário não encontrado', 404);
      if (appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') throw new AppError('Este horário não foi atendido', 409);
    }

    const com = await this.commission(businessId, c.professionalId, c.items, cents(c.discount));
    const sub = c.items.reduce((t, i) => t + cents(i.total), 0);
    const cashLines = lines.filter((l) => l.f.entersCash);
    const main = [...lines].sort((a, b) => b.amount - a.amount)[0];

    await prisma.$transaction(async (tx) => {
      // Baixa do estoque, com conferência para não vender o que acabou.
      for (const i of c.items.filter((x) => x.kind === 'PRODUCT' && x.productId)) {
        const { count } = await tx.product.updateMany({
          where: { id: i.productId!, businessId, currentStock: { gte: i.quantity } },
          data: { currentStock: { decrement: i.quantity } },
        });
        if (!count) throw new AppError(`Estoque insuficiente de ${i.name}`, 409);
        // Registro no histórico do estoque (aparece na tela Estoque).
        const prod = await tx.product.findUniqueOrThrow({ where: { id: i.productId! }, select: { currentStock: true, costPrice: true } });
        await tx.stockMovement.create({
          data: {
            businessId, productId: i.productId!, type: 'SALE', quantity: -i.quantity,
            previousStock: Number(prod.currentStock) + i.quantity, newStock: Number(prod.currentStock),
            unitCost: prod.costPrice, totalCost: Number(prod.costPrice) * i.quantity,
            appointmentId: c.appointmentId ?? undefined, userId: viewer.userId, notes: c.appointmentId ? 'Venda no pagamento' : 'Venda rápida',
          },
        });
      }
      const claimed = await tx.comanda.updateMany({
        where: { id, businessId, status: 'OPEN' },
        data: { status: 'PAID', paidAt: new Date(), closedById: viewer.userId },
      });
      if (!claimed.count) throw new AppError('Esta comanda já foi encerrada', 409);
      await tx.comandaPayment.createMany({
        data: lines.map((l) => ({
          businessId, comandaId: id, formId: l.f.id, formName: l.f.name, kind: l.f.kind, entersCash: l.f.entersCash,
          amount: money(l.amount), cashGiven: l.cashGiven ?? null,
        })),
      });
      // Um registro por horário nos relatórios de comissão (o mesmo que o Financeiro já lê).
      const payment = await tx.payment.create({
        data: {
          businessId, appointmentId: c.appointmentId, clientId: c.clientId, professionalId: c.professionalId,
          amount: money(sub), discount: Number(c.discount), finalAmount: money(total),
          method: METHOD[main.f.kind], status: 'COMPLETED',
          commissionRate: com.services.base + com.products.base ? Math.round((com.total / (com.services.base + com.products.base)) * 10000) / 100 : 0,
          commissionAmount: money(com.total), businessAmount: money(total - com.total),
          notes: 'Comanda', registeredById: viewer.userId,
        },
        select: { id: true },
      });
      await tx.comanda.updateMany({ where: { id, businessId }, data: { paymentId: payment.id } });

      // Caixa do dia: só entra o que é dinheiro de verdade (assinatura e cortesia não).
      const day = brDay();
      const perField: Record<string, number> = {};
      for (const l of cashLines) {
        const field = CASH_FIELD[METHOD[l.f.kind]];
        perField[field] = (perField[field] ?? 0) + l.amount;
      }
      const incr: Record<string, { increment: number }> = {};
      for (const [k, v] of Object.entries(perField)) incr[k] = { increment: money(v) };
      const received = cashLines.reduce((t, l) => t + l.amount, 0);
      const base = {
        ...incr,
        totalRevenue: { increment: money(received) },
        totalCommissions: { increment: money(com.total) },
        businessProfit: { increment: money(received - com.total) },
        appointmentCount: { increment: 1 },
      };
      const reg = await tx.cashRegister.findFirst({ where: { businessId, date: day }, select: { id: true } });
      if (reg) await tx.cashRegister.update({ where: { id: reg.id, businessId }, data: base });
      else {
        const start: Record<string, number> = {};
        for (const [k, v] of Object.entries(base)) start[k] = (v as { increment: number }).increment;
        await tx.cashRegister.create({ data: { businessId, date: day, ...start } as Prisma.CashRegisterUncheckedCreateInput });
      }
    });

    if (c.appointmentId && appt && appt.status !== 'COMPLETED') await agendaService.setStatus(businessId, c.appointmentId, { status: 'COMPLETED' });
    else await clientsService.updateStats(c.clientId, businessId);
    // Recibo automático: se não der para mandar (sem WhatsApp, bloqueado), o pagamento continua valendo.
    if (receipt) await this.sendReceipt(businessId, id, viewer).catch(() => undefined);
    return this.view(businessId, id, viewer);
  }

  // ---------- estorno ----------
  /** Desfaz um pagamento: devolve o estoque, tira do caixa e da comissão e reabre a conta para corrigir. Só dono e gestor. */
  async refund(businessId: string, id: string, viewer: Viewer, reason?: string) {
    if (!viewer.owner) throw new AppError('Só o dono ou o gestor pode estornar um pagamento', 403);
    const c = await this.load(businessId, id, viewer);
    if (c.status !== 'PAID') throw new AppError('Só dá para estornar uma conta já paga', 409);
    const pay = c.paymentId ? await prisma.payment.findFirst({ where: { id: c.paymentId, businessId } }) : null;
    if (pay?.commissionPayoutId) throw new AppError('A comissão deste pagamento já foi repassada ao profissional. Não dá para estornar', 409);
    const day = brDay(new Date(c.paidAt ?? c.updatedAt));
    const reg = await prisma.cashRegister.findFirst({ where: { businessId, date: day } });
    if (reg?.isClosed) throw new AppError('O caixa daquele dia já foi fechado. Não dá para estornar', 409);

    const perField: Record<string, number> = {};
    for (const p of c.payments.filter((x) => x.entersCash)) {
      const field = CASH_FIELD[METHOD[p.kind]];
      perField[field] = (perField[field] ?? 0) + cents(p.amount);
    }
    const received = Object.values(perField).reduce((t, v) => t + v, 0);
    const commission = cents(pay?.commissionAmount ?? 0);
    const motivo = (reason ?? '').trim().slice(0, 200);

    await prisma.$transaction(async (tx) => {
      for (const i of c.items.filter((x) => x.kind === 'PRODUCT' && x.productId)) {
        const prod = await tx.product.findFirst({ where: { id: i.productId!, businessId }, select: { currentStock: true, costPrice: true } });
        if (!prod) continue;
        await tx.product.updateMany({ where: { id: i.productId!, businessId }, data: { currentStock: { increment: i.quantity } } });
        await tx.stockMovement.create({
          data: {
            businessId, productId: i.productId!, type: 'RETURN', quantity: i.quantity,
            previousStock: Number(prod.currentStock), newStock: Number(prod.currentStock) + i.quantity,
            unitCost: prod.costPrice, totalCost: Number(prod.costPrice) * i.quantity,
            appointmentId: c.appointmentId ?? undefined, userId: viewer.userId, notes: 'Estorno de pagamento',
          },
        });
      }
      const reopened = await tx.comanda.updateMany({
        where: { id, businessId, status: 'PAID' },
        data: { status: 'OPEN', paidAt: null, closedById: null, paymentId: null, returnAt: null },
      });
      if (!reopened.count) throw new AppError('Esta conta já foi estornada', 409);
      await tx.comandaPayment.deleteMany({ where: { comandaId: id, businessId } });
      if (pay) {
        await tx.payment.updateMany({
          where: { id: pay.id, businessId },
          data: { status: 'REFUNDED', notes: `${pay.notes ?? 'Comanda'} · Estornado${motivo ? `: ${motivo}` : ''}` },
        });
      }
      if (reg) {
        const dec: Record<string, { decrement: number }> = {};
        for (const [k, v] of Object.entries(perField)) dec[k] = { decrement: money(v) };
        await tx.cashRegister.update({
          where: { id: reg.id, businessId },
          data: {
            ...dec,
            totalRevenue: { decrement: money(received) },
            totalCommissions: { decrement: money(commission) },
            businessProfit: { decrement: money(received - commission) },
            appointmentCount: { decrement: 1 },
          },
        });
      }
    });

    // O horário volta a ficar "confirmado" até a conta ser paga de novo.
    if (c.appointmentId) {
      await prisma.appointment.updateMany({ where: { id: c.appointmentId, ...appointmentScope(businessId), status: 'COMPLETED' }, data: { status: 'CONFIRMED' } });
    }
    await clientsService.updateStats(c.clientId, businessId);
    return this.view(businessId, id, viewer);
  }

  // ---------- depois de pagar ----------
  async markReturn(businessId: string, id: string, viewer: Viewer, input: { days?: number; date?: string }) {
    const c = await this.load(businessId, id, viewer);
    const at = input.date
      ? new Date(`${input.date}T12:00:00-03:00`)
      : new Date((c.paidAt ?? new Date()).getTime() + (input.days ?? 0) * 86400000);
    await prisma.comanda.updateMany({ where: { id, businessId }, data: { returnAt: at } });
    return this.view(businessId, id, viewer);
  }

  async sendReceipt(businessId: string, id: string, viewer: Viewer) {
    const c = await this.load(businessId, id, viewer);
    if (c.status !== 'PAID') throw new AppError('A comanda ainda não foi paga', 409);
    const [business, client, appt] = await Promise.all([
      prisma.business.findUnique({ where: { id: businessId }, select: { name: true, slug: true, status: true, settings: true } }),
      prisma.client.findFirst({ where: { id: c.clientId, businessId }, select: { name: true, phone: true, blocked: true } }),
      c.appointmentId ? prisma.appointment.findFirst({ where: { id: c.appointmentId, businessId }, select: { walkInName: true } }) : null,
    ]);
    if (!client || appt?.walkInName || client.phone === WALKIN_PHONE) throw new AppError('Este cliente não tem WhatsApp cadastrado', 409);
    if (client.blocked) throw new AppError('Cliente bloqueado', 409);
    const paid = c.payments.map((p) => `${p.formName} ${brl(cents(p.amount))}`).join(' · ');
    const link = business ? bookingUrl(business) : '';
    const text = [
      `🧾 *Recibo · ${business?.name ?? ''}*`,
      `👤 ${client.name.split(' ')[0]}`,
      `✂️ ${c.items.map((i) => (i.quantity > 1 ? `${i.name} x${i.quantity}` : i.name)).join(', ')}`,
      ...(Number(c.discount) > 0 ? [`🏷️ Desconto ${brl(cents(c.discount))}`] : []),
      `💰 Total *${brl(cents(c.total))}*`,
      `💳 ${paid}`,
      'Obrigado pela visita! 🙏',
      ...(link ? [`📅 *Marque seu próximo horário:*\n${link}`] : []),
    ].join('\n\n');
    await prisma.outboxMessage.createMany({
      data: [{
        businessId, clientId: c.clientId, appointmentId: c.appointmentId ?? undefined, kind: 'receipt',
        dedupeKey: `receipt:${c.id}:${(c.paidAt ?? new Date(0)).getTime()}`, scheduledFor: new Date(), text,
      }],
      skipDuplicates: true,
    });
    return { queued: true };
  }
}

export const comandaService = new ComandaService();
