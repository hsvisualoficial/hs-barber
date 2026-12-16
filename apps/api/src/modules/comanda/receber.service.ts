import { prisma } from '../../config';
import { servicoDeLancamentos, Linha } from './lancamentos';

const lin = (r: { id: string; description: string; payer: string | null; amount: unknown; dueDate: Date; status: string; repeatMonthly: boolean; nextId: string | null; receivedAt: Date | null }): Linha => ({
  id: r.id, description: r.description, payer: r.payer, amount: r.amount, dueDate: r.dueDate, status: r.status,
  repeatMonthly: r.repeatMonthly, nextId: r.nextId, doneAt: r.receivedAt,
});

/** Contas a receber: o dono anota o que vai cair de fora da comanda e dá baixa quando cair. */
const base = servicoDeLancamentos({
  nome: 'lançamento',
  feito: 'RECEIVED',
  async list(businessId, status, take) {
    const rows = status === 'OPEN'
      ? await prisma.receivable.findMany({ where: { businessId, status: 'OPEN' }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] })
      : await prisma.receivable.findMany({ where: { businessId, status: 'RECEIVED' }, orderBy: { receivedAt: 'desc' }, take });
    return rows.map(lin);
  },
  async get(businessId, id) {
    const r = await prisma.receivable.findFirst({ where: { id, businessId } });
    return r ? lin(r) : null;
  },
  async create(d) {
    const r = await prisma.receivable.create({ data: d });
    return { id: r.id };
  },
  async finish(id, nextId) { await prisma.receivable.update({ where: { id }, data: { status: 'RECEIVED', receivedAt: new Date(), nextId } }); },
  async reopen(id) { await prisma.receivable.update({ where: { id }, data: { status: 'OPEN', receivedAt: null, nextId: null } }); },
  async remove(id) { await prisma.receivable.delete({ where: { id } }); },
  textos: { ja: 'Este valor já foi recebido', nao: 'Este valor não está como recebido', antes: 'Desfaça o recebimento antes de apagar' },
});

export const receberService = {
  ...base,
  async view(businessId: string) {
    const v = await base.view(businessId);
    return { ...v, received: v.done.map((r) => ({ ...r, receivedAt: r.doneAt })) };
  },
};
