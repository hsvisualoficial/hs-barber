import { prisma } from '../../config';
import { AppError } from '../../common/errors';
import { brDay } from './caixa.service';

const cents = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const money = (c: number) => c / 100;
const day = (d: Date) => d.toISOString().slice(0, 10);

/** Fluxo de caixa do mês: o que entrou e saiu (realizado) e o que ainda vai entrar e sair (previsto), dia a dia. */
export const fluxoService = {
  async month(businessId: string, ym?: string) {
    const hoje = brDay();
    const alvo = ym ?? day(hoje).slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(alvo)) throw new AppError('Mês inválido', 400);
    const [y, m] = alvo.split('-').map(Number);
    const ini = new Date(Date.UTC(y, m - 1, 1));
    const fim = new Date(Date.UTC(y, m, 1)); // exclusivo
    // Os horários reais são guardados em UTC; o dia de Brasília começa 3 h depois da meia-noite UTC.
    const iniReal = new Date(ini.getTime() + 3 * 3600000);
    const fimReal = new Date(fim.getTime() + 3 * 3600000);

    const [vendas, recebidos, pagos, repasses, aReceber, aPagar] = await Promise.all([
      prisma.comandaPayment.findMany({ where: { businessId, createdAt: { gte: iniReal, lt: fimReal }, comanda: { status: 'PAID' } }, select: { amount: true, createdAt: true } }),
      prisma.receivable.findMany({ where: { businessId, status: 'RECEIVED', receivedAt: { gte: iniReal, lt: fimReal } }, select: { amount: true, receivedAt: true } }),
      prisma.payable.findMany({ where: { businessId, status: 'PAID', paidAt: { gte: iniReal, lt: fimReal } }, select: { amount: true, paidAt: true } }),
      prisma.commissionPayout.findMany({ where: { businessId, status: 'PAID', paidAt: { gte: iniReal, lt: fimReal } }, select: { totalAmount: true, paidAt: true } }),
      prisma.receivable.findMany({ where: { businessId, status: 'OPEN', dueDate: { gte: ini, lt: fim } }, select: { amount: true, dueDate: true } }),
      prisma.payable.findMany({ where: { businessId, status: 'OPEN', dueDate: { gte: ini, lt: fim } }, select: { amount: true, dueDate: true } }),
    ]);

    const dias = new Map<string, { in: number; out: number; planIn: number; planOut: number }>();
    const d = (k: string) => {
      let r = dias.get(k);
      if (!r) { r = { in: 0, out: 0, planIn: 0, planOut: 0 }; dias.set(k, r); }
      return r;
    };
    for (const v of vendas) d(day(brDay(v.createdAt))).in += cents(v.amount);
    for (const r of recebidos) d(day(brDay(r.receivedAt!))).in += cents(r.amount);
    for (const p of pagos) d(day(brDay(p.paidAt!))).out += cents(p.amount);
    for (const r of repasses) d(day(brDay(r.paidAt!))).out += cents(r.totalAmount);
    for (const r of aReceber) d(day(r.dueDate)).planIn += cents(r.amount);
    for (const p of aPagar) d(day(p.dueDate)).planOut += cents(p.amount);

    const lista = [...dias.entries()].sort(([a], [b]) => (a < b ? 1 : -1)).map(([date, r]) => ({
      date, in: money(r.in), out: money(r.out), planIn: money(r.planIn), planOut: money(r.planOut), balance: money(r.in - r.out),
    }));
    const soma = (f: (r: { in: number; out: number; planIn: number; planOut: number }) => number) => [...dias.values()].reduce((t, r) => t + f(r), 0);
    const entrou = soma((r) => r.in);
    const saiu = soma((r) => r.out);
    const planIn = soma((r) => r.planIn);
    const planOut = soma((r) => r.planOut);
    return {
      month: alvo, today: day(hoje),
      in: money(entrou), out: money(saiu), balance: money(entrou - saiu),
      planIn: money(planIn), planOut: money(planOut), planBalance: money(planIn - planOut),
      projected: money(entrou - saiu + planIn - planOut),
      days: lista,
    };
  },
};
