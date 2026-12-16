import { prisma } from '../../config';
import { AppError } from '../../common/errors';
import { brDay } from './caixa.service';

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Contas a receber: o dono anota o que vai cair de fora da comanda e dá baixa quando cair. */
class ReceberService {
  async view(businessId: string) {
    const today = brDay();
    const [open, done] = await Promise.all([
      prisma.receivable.findMany({ where: { businessId, status: 'OPEN' }, orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }] }),
      prisma.receivable.findMany({ where: { businessId, status: 'RECEIVED' }, orderBy: { receivedAt: 'desc' }, take: 12 }),
    ]);
    const row = (r: (typeof open)[number]) => ({
      id: r.id, description: r.description, payer: r.payer, amount: Number(r.amount), dueDate: day(r.dueDate), receivedAt: r.receivedAt,
    });
    const late = open.filter((r) => r.dueDate < today).map(row);
    const next = open.filter((r) => r.dueDate >= today).map(row);
    const sum = (l: Array<{ amount: number }>) => Math.round(l.reduce((t, r) => t + r.amount * 100, 0)) / 100;
    return { today: day(today), late, next, received: done.map(row), totalLate: sum(late), totalNext: sum(next), total: sum([...late, ...next]) };
  }

  async create(businessId: string, userId: string, data: { description: string; payer?: string; amount: number; dueDate: string }) {
    const r = await prisma.receivable.create({
      data: { businessId, createdById: userId, description: data.description, payer: data.payer || null, amount: data.amount, dueDate: new Date(`${data.dueDate}T00:00:00.000Z`) },
    });
    return { id: r.id };
  }

  private async find(businessId: string, id: string) {
    const r = await prisma.receivable.findFirst({ where: { id, businessId } });
    if (!r) throw new AppError('Lançamento não encontrado', 404);
    return r;
  }

  async receive(businessId: string, id: string) {
    const r = await this.find(businessId, id);
    if (r.status !== 'OPEN') throw new AppError('Este valor já foi recebido', 409);
    await prisma.receivable.update({ where: { id }, data: { status: 'RECEIVED', receivedAt: new Date() } });
    return { ok: true };
  }

  async undo(businessId: string, id: string) {
    const r = await this.find(businessId, id);
    if (r.status !== 'RECEIVED') throw new AppError('Este valor não está como recebido', 409);
    await prisma.receivable.update({ where: { id }, data: { status: 'OPEN', receivedAt: null } });
    return { ok: true };
  }

  async remove(businessId: string, id: string) {
    const r = await this.find(businessId, id);
    if (r.status !== 'OPEN') throw new AppError('Desfaça o recebimento antes de apagar', 409);
    await prisma.receivable.delete({ where: { id } });
    return { ok: true };
  }
}

export const receberService = new ReceberService();
