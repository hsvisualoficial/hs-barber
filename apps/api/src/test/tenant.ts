import { beforeEach, beforeAll, afterAll, vi } from 'vitest';
import { once } from 'node:events';
import type { Server } from 'node:http';
import jwt from 'jsonwebtoken';
import pino from 'pino';

export const A = 'business-A';
export const B = 'business-B';
type Row = Record<string, any>;
export const db: Record<string, Row[]> = {};
export const writes: { model: string; method: string; args: Row }[] = [];
export const queued = vi.fn();
export const workers: Record<string, (job: Row) => Promise<unknown>> = {};
export const redis = {
  get: vi.fn(), setex: vi.fn(), del: vi.fn(), incr: vi.fn(), expire: vi.fn(),
};
export const whatsapp = {
  createInstance: vi.fn(), configureWebhook: vi.fn(), getQRCode: vi.fn(),
  logout: vi.fn(), sendText: vi.fn(async () => ({ messageId: 'mid' })), sendButtons: vi.fn(),
  getInstanceStatus: vi.fn(async () => ({ state: 'open' })),
};

// Fixtures supply the included relations. Match the actual Prisma predicates
// against both tenants, including compound keys and nested relation filters.
export function seed(rows: Record<string, Row[]>) {
  Object.assign(db, structuredClone(rows));
}

function matches(row: Row, where: Row = {}): boolean {
  return Object.entries(where).every(([key, filter]) => {
    if (filter === undefined) return true;
    const list = Array.isArray(filter) ? filter : [filter];
    if (key === 'OR') return list.some(f => matches(row, f));
    if (key === 'AND') return list.every(f => matches(row, f));
    if (key === 'NOT') return !list.some(f => matches(row, f));
    if (key.includes('_') && !(key in row)) return matches(row, filter);
    return compares(row[key], filter);
  });
}

function includeRelations(row: Row, include?: Row): Row {
  if (!include) return row;
  const output = { ...row };
  for (const [key, relation] of Object.entries(include)) {
    if (!Array.isArray(row[key]) || !relation.where) continue;
    output[key] = row[key].filter((item: Row) => matches(item, relation.where));
  }
  return output;
}

function compares(value: any, filter: any): boolean {
  if (filter === null) return value == null;
  if (filter instanceof Date) return value?.valueOf() === filter.valueOf();
  if (typeof filter !== 'object') return value === filter;
  if (filter.mode === 'insensitive' && typeof filter.equals === 'string') {
    return typeof value === 'string' && value.toLowerCase() === filter.equals.toLowerCase();
  }
  return Object.entries<any>(filter).every(([op, v]) => {
    switch (op) {
      case 'mode': return true;
      case 'equals': case 'is': return compares(value, v);
      case 'not': case 'isNot': return !compares(value, v);
      case 'in': return v.includes(value);
      case 'notIn': return !v.includes(value);
      case 'lt': return value < v;
      case 'lte': return value <= v;
      case 'gt': return value > v;
      case 'gte': return value >= v;
      case 'contains': return value?.includes(v);
      case 'has': return value?.includes(v);
      case 'every': return (value ?? []).every((item: Row) => matches(item, v));
      case 'some': return (value ?? []).some((item: Row) => matches(item, v));
      case 'none': return !(value ?? []).some((item: Row) => matches(item, v));
      default: return value != null && matches(value, { [op]: v });
    }
  });
}

function aggregate(rows: Row[], args: Row) {
  const result: Row = {};
  for (const key of ['_sum', '_avg', '_min', '_max', '_count']) {
    if (!args[key]) continue;
    if (key === '_count' && args[key] === true) {
      result._count = rows.length;
      continue;
    }
    result[key] = {};
    for (const field of Object.keys(args[key])) {
      const values = rows.map(row => row[field]).filter(x => x != null);
      const sum = values.reduce((a, b) => a + Number(b), 0);
      if (key === '_count') result[key][field] = field === '_all' ? rows.length : values.length;
      else if (!values.length) result[key][field] = null;
      else if (key === '_sum') result[key][field] = sum;
      else if (key === '_avg') result[key][field] = sum / values.length;
      else result[key][field] = key === '_max' ? Math.max(...values) : Math.min(...values);
    }
  }
  return result;
}

function delegate(model: string) {
  const result: Row = {};
  const read = ['findFirst', 'findUnique', 'findMany', 'count', 'aggregate', 'groupBy'];
  const write = ['create', 'createMany', 'createManyAndReturn', 'update', 'updateMany', 'delete', 'deleteMany', 'upsert'];
  for (const method of [...read, ...write]) {
    result[method] = vi.fn(async (args: Row = {}) => {
      if (write.includes(method)) writes.push({ model, method, args });
      const rows = db[model] ??= [];
      const found = rows.filter(row => matches(row, args.where));
      if (method === 'findMany') return found.map(row => includeRelations(row, args.include));
      if (method === 'findFirst' || method === 'findUnique') {
        return found.length ? includeRelations(found[0], args.include) : null;
      }
      if (method === 'count') return found.length;
      if (method === 'aggregate') return aggregate(found, args);
      if (method === 'groupBy') {
        const groups = new Map<string, Row[]>();
        for (const row of found) {
          const key = JSON.stringify(args.by.map((k: string) => row[k]));
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key)!.push(row);
        }
        return [...groups.values()].map(group => ({
          ...Object.fromEntries(args.by.map((k: string) => [k, group[0][k]])),
          ...aggregate(group, args),
        }));
      }
      if (method.startsWith('create') || (method === 'upsert' && !found.length)) {
        const added = [args.data ?? args.create].flat().map(data => {
          const row = { id: model + '-' + rows.length, ...data };
          rows.push(row);
          return row;
        });
        if (method === 'createManyAndReturn') return added;
        return method === 'createMany' ? { count: added.length } : added[0];
      }
      if (!method.endsWith('Many') && found.length !== 1) throw new Error('Registro ausente ou ambíguo');
      for (const row of found) {
        if (method.startsWith('delete')) rows.splice(rows.indexOf(row), 1);
        else for (const [key, value] of Object.entries<any>(args.data ?? args.update)) {
          if (value?.increment !== undefined) row[key] += value.increment;
          else if (value?.decrement !== undefined) row[key] -= value.decrement;
          else if (value !== undefined) row[key] = value;
        }
      }
      return method.endsWith('Many') ? { count: found.length } : found[0];
    });
  }
  return result;
}

export const prisma: Row = new Proxy({
  $executeRaw: vi.fn(async () => 0),
  $transaction: vi.fn(async (fn: any): Promise<any> =>
    typeof fn === 'function' ? fn(prisma) : Promise.all(fn)),
} as Row, {
  get(target, key: string) {
    return target[key] ??= delegate(key);
  },
});

export const env = {
  JWT_SECRET: 'test-only', JWT_REFRESH_SECRET: 'test-refresh',
  JWT_EXPIRES_IN: '1h', JWT_REFRESH_EXPIRES_IN: '7d', EVOLUTION_API_KEY: 'test-evolution',
  FRONTEND_URL: 'http://localhost', RATE_LIMIT_WINDOW_MS: 60000, RATE_LIMIT_MAX_REQUESTS: 10000,
};
vi.mock('../config', () => ({
  prisma, redis, env, bullmqConnection: {},
  logger: pino({ enabled: false }),
}));
// Os testes antigos tratam de isolamento e não descrevem a sessão: assumem um usuário ativo.
// Quando o cadastro de teste informa a situação da senha, vale a regra real.
vi.mock('../common/middleware/session', async importOriginal => {
  const real = await importOriginal<typeof import('../common/middleware/session')>();
  return {
    loadSession: async (userId: string, businessId: string) =>
      db.user?.some(row => row.id === userId && row.passwordProvisional !== undefined)
        ? real.loadSession(userId, businessId)
        : { id: userId, businessId, isActive: true, passwordProvisional: false, passwordChangedAt: null, business: { status: 'ACTIVE' } },
  };
});
vi.mock('bullmq', () => ({
  Queue: class { add = queued; remove = queued; getJob = vi.fn(); },
  Worker: class {
    on = vi.fn();
    constructor(name: string, handler: (job: Row) => Promise<unknown>) { workers[name] = handler; }
  },
}));
vi.mock('ioredis', () => ({ Redis: class { get = redis.get; setex = redis.setex; del = redis.del; } }));
vi.mock('../modules/whatsapp/whatsapp.service', () => ({
  getWhatsAppService: vi.fn(() => whatsapp),
  getSystemWhatsAppService: vi.fn(() => whatsapp),
  SYSTEM_INSTANCE_NAME: 'bela360_system',
}));

let server: Server;
let origin: string;
beforeAll(async () => {
  // Load the real app only after all service replacements are in place.
  const { app } = await import('../app.js');
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Servidor de teste indisponível');
  origin = 'http://127.0.0.1:' + address.port;
});

beforeEach(() => {
  for (const key of Object.keys(db)) delete db[key];
  writes.length = 0;
  vi.clearAllMocks();
  // O acesso agora exige sessão aberta no Redis.
  redis.get.mockImplementation(async (key: string) => (key.startsWith('refresh:') ? 'sessao' : undefined));
});

afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
});

export async function request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const token = jwt.sign({ businessId: A, userId: 'user-A', role: 'OWNER' }, env.JWT_SECRET);
  const res = await fetch(origin + path, {
    method, headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  return { status: res.status, body: res.headers.get('content-type')?.includes('json') ? JSON.parse(raw) : raw };
}
