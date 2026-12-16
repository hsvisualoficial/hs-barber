import { prisma } from '../../config';
import { servicoDeLancamentos, Linha } from './lancamentos';

const lin = (r: { id: string; description: string; payer: string | null; amount: unknown; dueDate: Date; status: string; repeatMonthly: boolean; nextId: string | null; paidAt: Date | null }): Linha => ({
  id: r.id, description: r.description, payer: r.payer, amount: r.amount, dueDate: r.dueDate, status: r.status,
  repeatMonthly: r.repeatMonthly, nextId: r.nextId, doneAt: r.paidAt,
});

/** Contas a pagar: aluguel, fornecedores e contas fixas, com vencimento. */
export const pagarService = servicoDeLancamentos({
  nome: 'lançamento',
  feito: 'PAID',
  async list(businessId, status, take) {
    const rows = status === 'OPEN'
      ? await prisma.payable.findMany({ where: { businessId, status: 'OPEN' }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] })
      : await prisma.payable.findMany({ where: { businessId, status: 'PAID' }, orderBy: { paidAt: 'desc' }, take });
    return rows.map(lin);
  },
  async get(businessId, id) {
    const r = await prisma.payable.findFirst({ where: { id, businessId } });
    return r ? lin(r) : null;
  },
  async create(d) {
    const r = await prisma.payable.create({ data: d });
    return { id: r.id };
  },
  async finish(id, nextId) { await prisma.payable.update({ where: { id }, data: { status: 'PAID', paidAt: new Date(), nextId } }); },
  async reopen(id) { await prisma.payable.update({ where: { id }, data: { status: 'OPEN', paidAt: null, nextId: null } }); },
  async remove(id) { await prisma.payable.delete({ where: { id } }); },
  textos: { ja: 'Esta conta já foi paga', nao: 'Esta conta não está como paga', antes: 'Desfaça o pagamento antes de apagar' },
});
