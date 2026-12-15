import { Prisma } from '@prisma/client';
import { prisma } from '../../config';
import { AppError } from '../../common/errors';

const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const money = (c: number) => c / 100;

/** O dia do caixa é o dia de Brasília, guardado como meia-noite UTC daquela data. */
export function brDay(d: Date = new Date()): Date {
  return new Date(`${new Date(d.getTime() - 3 * 3600000).toISOString().slice(0, 10)}T00:00:00.000Z`);
}
const dayLabel = (d: Date) => d.toISOString().slice(0, 10);

/** Caixa do dia: troco inicial, vendas por forma, sangria, suprimento e conferência do dinheiro. */
class CaixaService {
  private async movements(businessId: string, day: Date) {
    return prisma.cashMovement.findMany({ where: { businessId, date: day }, orderBy: { createdAt: 'asc' } });
  }

  async view(businessId: string, date?: string) {
    const day = date ? new Date(`${date}T00:00:00.000Z`) : brDay();
    const [reg, moves] = await Promise.all([
      prisma.cashRegister.findFirst({ where: { businessId, date: day }, include: { closedBy: { select: { name: true } } } }),
      this.movements(businessId, day),
    ]);
    const sangria = moves.filter((m) => m.type === 'SANGRIA').reduce((t, m) => t + cents(m.amount), 0);
    const suprimento = moves.filter((m) => m.type === 'SUPRIMENTO').reduce((t, m) => t + cents(m.amount), 0);
    const opening = cents(reg?.openingAmount);
    const sales = cents(reg?.cashTotal);
    const expected = opening + sales + suprimento - sangria;
    return {
      date: dayLabel(day),
      opened: !!reg?.openedAt,
      closed: !!reg?.isClosed,
      openingAmount: money(opening),
      openedAt: reg?.openedAt ?? null,
      cash: {
        sales: money(sales), supplies: money(suprimento), withdrawals: money(sangria), expected: money(expected),
      },
      others: {
        pix: Number(reg?.pixTotal ?? 0), debit: Number(reg?.debitTotal ?? 0),
        credit: Number(reg?.creditTotal ?? 0), other: Number(reg?.otherTotal ?? 0),
      },
      totalRevenue: Number(reg?.totalRevenue ?? 0),
      count: reg?.appointmentCount ?? 0,
      counted: reg?.countedCash == null ? null : Number(reg.countedCash),
      difference: reg?.cashDifference == null ? null : Number(reg.cashDifference),
      closedAt: reg?.closedAt ?? null,
      closedBy: reg?.closedBy?.name ?? null,
      movements: moves.map((m) => ({ id: m.id, type: m.type, amount: Number(m.amount), reason: m.reason, at: m.createdAt })),
    };
  }

  private async register(businessId: string, day: Date) {
    return prisma.cashRegister.findFirst({ where: { businessId, date: day } });
  }

  /** Abre o caixa do dia com o troco. Pode abrir depois de já ter vendido; só não depois de fechar. */
  async open(businessId: string, userId: string, opening: number) {
    const day = brDay();
    const reg = await this.register(businessId, day);
    if (reg?.isClosed) throw new AppError('O caixa de hoje já foi fechado', 409);
    if (reg?.openedAt) throw new AppError('O caixa de hoje já está aberto', 409);
    const data = { openingAmount: money(cents(opening)), openedAt: new Date(), openedById: userId };
    if (reg) await prisma.cashRegister.update({ where: { id: reg.id, businessId }, data });
    else await prisma.cashRegister.create({ data: { businessId, date: day, ...data } as Prisma.CashRegisterUncheckedCreateInput });
    return this.view(businessId);
  }

  async move(businessId: string, userId: string, type: 'SANGRIA' | 'SUPRIMENTO', amount: number, reason: string) {
    const day = brDay();
    const reg = await this.register(businessId, day);
    if (reg?.isClosed) throw new AppError('O caixa de hoje já foi fechado', 409);
    if (type === 'SANGRIA') {
      const now = await this.view(businessId);
      if (cents(amount) > cents(now.cash.expected)) throw new AppError('Não tem tanto dinheiro no caixa para tirar', 409);
    }
    await prisma.cashMovement.create({ data: { businessId, date: day, type, amount: money(cents(amount)), reason: reason.trim(), userId } });
    return this.view(businessId);
  }

  async removeMove(businessId: string, id: string) {
    const day = brDay();
    const reg = await this.register(businessId, day);
    if (reg?.isClosed) throw new AppError('O caixa de hoje já foi fechado', 409);
    const { count } = await prisma.cashMovement.deleteMany({ where: { id, businessId, date: day } });
    if (!count) throw new AppError('Lançamento não encontrado', 404);
    return this.view(businessId);
  }

  /** Fecha o dia: guarda o que foi contado na gaveta e a diferença para o que deveria ter. */
  async close(businessId: string, userId: string, counted: number, notes?: string) {
    const day = brDay();
    const reg = await this.register(businessId, day);
    if (reg?.isClosed) throw new AppError('O caixa de hoje já foi fechado', 409);
    const now = await this.view(businessId);
    const diff = money(cents(counted) - cents(now.cash.expected));
    const data = {
      isClosed: true, closedAt: new Date(), closedById: userId, countedCash: money(cents(counted)),
      cashDifference: diff, notes: notes?.trim() || null,
    };
    if (reg) await prisma.cashRegister.update({ where: { id: reg.id, businessId }, data });
    else await prisma.cashRegister.create({ data: { businessId, date: day, ...data } as Prisma.CashRegisterUncheckedCreateInput });
    return this.view(businessId);
  }

  /** Desfaz o fechamento do dia, para corrigir um engano. */
  async reopen(businessId: string) {
    const day = brDay();
    const reg = await this.register(businessId, day);
    if (!reg?.isClosed) throw new AppError('O caixa de hoje não está fechado', 409);
    await prisma.cashRegister.update({
      where: { id: reg.id, businessId },
      data: { isClosed: false, closedAt: null, closedById: null, countedCash: null, cashDifference: null },
    });
    return this.view(businessId);
  }
}

export const caixaService = new CaixaService();
