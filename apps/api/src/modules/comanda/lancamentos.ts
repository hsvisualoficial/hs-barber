import { AppError } from '../../common/errors';
import { brDay } from './caixa.service';

const day = (d: Date) => d.toISOString().slice(0, 10);

/** Mesmo dia do mês seguinte; se o mês não tem o dia (31), vai para o último dia dele. */
export function proximoMes(d: Date): Date {
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d.getUTCDate(), ultimo)));
}

export interface Linha {
  id: string; description: string; payer: string | null; amount: unknown; dueDate: Date;
  status: string; repeatMonthly: boolean; nextId: string | null; doneAt: Date | null;
}

/** O que muda entre contas a receber e a pagar: a tabela e a palavra para "feito". */
interface Lado {
  nome: string; // para mensagens: "lançamento"
  feito: 'RECEIVED' | 'PAID';
  list: (businessId: string, status: 'OPEN' | 'DONE', take?: number) => Promise<Linha[]>;
  get: (businessId: string, id: string) => Promise<Linha | null>;
  create: (data: { businessId: string; createdById: string; description: string; payer: string | null; amount: number; dueDate: Date; repeatMonthly: boolean }) => Promise<{ id: string }>;
  finish: (id: string, nextId: string | null) => Promise<void>;
  reopen: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  textos: { ja: string; nao: string; antes: string };
}

export function servicoDeLancamentos(lado: Lado) {
  const row = (r: Linha) => ({
    id: r.id, description: r.description, payer: r.payer, amount: Number(r.amount), dueDate: day(r.dueDate),
    doneAt: r.doneAt, repeat: r.repeatMonthly,
  });
  const find = async (businessId: string, id: string) => {
    const r = await lado.get(businessId, id);
    if (!r) throw new AppError('Lançamento não encontrado', 404);
    return r;
  };
  return {
    async view(businessId: string) {
      const today = brDay();
      const [open, done] = await Promise.all([lado.list(businessId, 'OPEN'), lado.list(businessId, 'DONE', 12)]);
      const late = open.filter((r) => r.dueDate < today).map(row);
      const next = open.filter((r) => r.dueDate >= today).map(row);
      const sum = (l: Array<{ amount: number }>) => Math.round(l.reduce((t, r) => t + r.amount * 100, 0)) / 100;
      return { today: day(today), late, next, done: done.map(row), totalLate: sum(late), totalNext: sum(next), total: sum([...late, ...next]) };
    },
    async create(businessId: string, userId: string, data: { description: string; payer?: string; amount: number; dueDate: string; repeat?: boolean }) {
      return lado.create({
        businessId, createdById: userId, description: data.description, payer: data.payer || null, amount: data.amount,
        dueDate: new Date(`${data.dueDate}T00:00:00.000Z`), repeatMonthly: data.repeat === true,
      });
    },
    /** Dá baixa. Se repete todo mês, já deixa o do mês seguinte criado. */
    async finish(businessId: string, userId: string, id: string) {
      const r = await find(businessId, id);
      if (r.status === lado.feito) throw new AppError(lado.textos.ja, 409);
      let nextId: string | null = null;
      if (r.repeatMonthly) {
        nextId = (await lado.create({
          businessId, createdById: userId, description: r.description, payer: r.payer, amount: Number(r.amount),
          dueDate: proximoMes(r.dueDate), repeatMonthly: true,
        })).id;
      }
      await lado.finish(id, nextId);
      return { ok: true, nextId };
    },
    async undo(businessId: string, id: string) {
      const r = await find(businessId, id);
      if (r.status !== lado.feito) throw new AppError(lado.textos.nao, 409);
      if (r.nextId) {
        const n = await lado.get(businessId, r.nextId);
        if (n && n.status === lado.feito) throw new AppError('O mês seguinte já foi dado como feito. Desfaça aquele primeiro.', 409);
        if (n) await lado.remove(n.id);
      }
      await lado.reopen(id);
      return { ok: true };
    },
    async remove(businessId: string, id: string) {
      const r = await find(businessId, id);
      if (r.status === lado.feito) throw new AppError(lado.textos.antes, 409);
      await lado.remove(id);
      return { ok: true };
    },
  };
}
