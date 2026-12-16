import { prisma } from '../../config';
import { AppError } from '../../common/errors';

const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const money = (c: number) => c / 100;
const METODOS = { CASH: 'Dinheiro', PIX: 'Pix', OTHER: 'Outra forma' } as const;
export type MetodoRepasse = keyof typeof METODOS;

interface Quem { userId: string; owner: boolean }

/** A pagar = comissão de pagamentos concluídos que ainda não entraram em nenhum repasse. */
const aPagar = (businessId: string, professionalId?: string) => ({
  businessId,
  status: 'COMPLETED' as const,
  commissionPayoutId: null,
  ...(professionalId ? { professionalId } : {}),
});

class ComissoesService {
  /** Quem vê: o dono vê todos; o colaborador vê só a própria comissão. */
  async view(businessId: string, quem: Quem) {
    const own = quem.owner ? undefined : quem.userId;
    const groups = await prisma.payment.groupBy({
      by: ['professionalId'],
      where: { ...aPagar(businessId, own), commissionAmount: { gt: 0 } },
      _sum: { commissionAmount: true },
      _count: true,
    });
    const ids = groups.map((g) => g.professionalId);
    const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids }, businessId }, select: { id: true, name: true } }) : [];
    const people = groups
      .map((g) => ({
        id: g.professionalId,
        name: users.find((u) => u.id === g.professionalId)?.name ?? 'Profissional',
        pending: money(cents(g._sum.commissionAmount)),
        count: g._count,
      }))
      .sort((a, b) => b.pending - a.pending);

    const payouts = await prisma.commissionPayout.findMany({
      where: { businessId, status: 'PAID', ...(own ? { professionalId: own } : {}) },
      orderBy: { paidAt: 'desc' },
      take: 12,
      select: { id: true, totalAmount: true, paymentMethod: true, paidAt: true, paymentCount: true, professional: { select: { name: true } } },
    });
    return {
      mine: !quem.owner,
      total: money(people.reduce((t, p) => t + cents(p.pending), 0)),
      people,
      paid: payouts.map((p) => ({
        id: p.id,
        name: p.professional.name,
        amount: Number(p.totalAmount),
        method: p.paymentMethod ?? '',
        paidAt: p.paidAt,
        count: p.paymentCount,
      })),
    };
  }

  /** Os atendimentos que formam o valor a pagar de um profissional. */
  async entries(businessId: string, professionalId: string, quem: Quem) {
    if (!quem.owner && quem.userId !== professionalId) throw new AppError('Você só vê a sua própria comissão', 403);
    const payments = await prisma.payment.findMany({
      where: { ...aPagar(businessId, professionalId), commissionAmount: { gt: 0 } },
      orderBy: { paidAt: 'desc' },
      take: 300,
      select: {
        id: true, paidAt: true, finalAmount: true, commissionAmount: true,
        client: { select: { name: true } },
        appointment: { select: { service: { select: { name: true } } } },
      },
    });
    const comandas = payments.length
      ? await prisma.comanda.findMany({
          where: { businessId, paymentId: { in: payments.map((p) => p.id) } },
          select: { paymentId: true, items: { select: { name: true, quantity: true } } },
        })
      : [];
    return payments.map((p) => {
      const itens = comandas.find((c) => c.paymentId === p.id)?.items ?? [];
      const names = itens.length ? itens.map((i) => (i.quantity > 1 ? `${i.quantity}× ${i.name}` : i.name)) : [p.appointment?.service?.name ?? 'Atendimento'];
      return {
        id: p.id,
        paidAt: p.paidAt,
        client: p.client?.name ?? '',
        items: names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : ''),
        amount: Number(p.finalAmount),
        commission: Number(p.commissionAmount),
      };
    });
  }

  /** Paga tudo o que está pendente de um profissional de uma vez (um repasse). */
  async pay(businessId: string, processedById: string, professionalId: string, method: MetodoRepasse) {
    const pro = await prisma.user.findFirst({ where: { id: professionalId, businessId }, select: { id: true } });
    if (!pro) throw new AppError('Profissional não encontrado', 404);
    return prisma.$transaction(async (tx) => {
      const payments = await tx.payment.findMany({ where: aPagar(businessId, professionalId), select: { id: true, commissionAmount: true, paidAt: true } });
      const total = payments.reduce((t, p) => t + cents(p.commissionAmount), 0);
      if (!payments.length || total <= 0) throw new AppError('Não há comissão a pagar para este profissional', 409);
      const dates = payments.map((p) => p.paidAt.getTime());
      const payout = await tx.commissionPayout.create({
        data: {
          businessId, professionalId, totalAmount: money(total), paymentCount: payments.length,
          periodStart: new Date(Math.min(...dates)), periodEnd: new Date(Math.max(...dates)),
          paymentMethod: METODOS[method], status: 'PAID', paidAt: new Date(), processedById,
        },
        select: { id: true },
      });
      const linked = await tx.payment.updateMany({
        where: { id: { in: payments.map((p) => p.id) }, ...aPagar(businessId, professionalId) },
        data: { commissionPayoutId: payout.id },
      });
      if (linked.count !== payments.length) throw new AppError('Algo mudou enquanto você pagava. Tente de novo', 409);
      return { id: payout.id, amount: money(total), count: payments.length };
    });
  }

  /** Desfaz um repasse pago por engano: o valor volta para "a pagar". */
  async undo(businessId: string, payoutId: string) {
    const payout = await prisma.commissionPayout.findFirst({ where: { id: payoutId, businessId }, select: { id: true, status: true } });
    if (!payout) throw new AppError('Repasse não encontrado', 404);
    if (payout.status !== 'PAID') throw new AppError('Este repasse não está pago', 409);
    await prisma.$transaction([
      prisma.payment.updateMany({ where: { commissionPayoutId: payoutId, businessId }, data: { commissionPayoutId: null } }),
      prisma.commissionPayout.update({ where: { id: payoutId, businessId }, data: { status: 'CANCELLED' } }),
    ]);
    return { success: true };
  }
}

export const comissoesService = new ComissoesService();
