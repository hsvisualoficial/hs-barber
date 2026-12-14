import { beforeEach, expect, it } from 'vitest';
import { A, B, request, seed, writes } from '../../test/tenant';
import { overviewService, series } from './overview.service';

const at = (date: string, time = '10:00') => new Date(`${date}T${time}:00-03:00`);
const service = { id: 'corte', businessId: A, name: 'Corte', price: 40, returnDays: 20 };
const barba = { id: 'barba', businessId: A, name: 'Barba', price: 60, returnDays: null };
const professional = { businessId: A, name: 'Rafael' };
const client = (id: string, extra = {}) => ({
  id, businessId: A, name: id, phone: '11' + id, birthDate: null, blocked: false, createdAt: at('2026-01-01'), ...extra,
});
const visit = (id: string, date: string, extra: Record<string, unknown> = {}) => ({
  id, businessId: A, clientId: 'ana', client: client('ana'), serviceId: 'corte', service, professionalId: 'p1',
  professional, extraServiceIds: [], price: null, status: 'COMPLETED', startTime: at(date), ...extra,
});

beforeEach(() => {
  const of = (id: string) => ({ clientId: id, client: client(id) });
  seed({
    business: [{ id: A, address: 'Rua 1', whatsappConnected: false }],
    service: [service, barba],
    user: [{ id: 'p1', businessId: A, name: 'Rafael', role: 'OWNER', isActive: true }],
    client: [
      client('ana', { createdAt: at('2026-12-02') }),
      client('bia', { birthDate: new Date('1990-12-14') }),
      client('caio'), client('duda'), client('edu', { blocked: true }),
      client('avulso', { phone: 'avulso' }),
      { ...client('zeca', { birthDate: new Date('1990-12-14') }), businessId: B },
    ],
    appointment: [
      // Às 23h de Brasília já é dia 2 em UTC: precisa contar no dia 1.
      visit('a1', '2026-12-01', { startTime: at('2026-12-01', '23:00') }),
      visit('a2', '2026-12-10', { extraServiceIds: ['barba'], price: 100 }),
      visit('old', '2026-11-20', of('caio')),
      visit('gone', '2026-10-01', of('duda')),
      visit('blocked', '2026-10-01', of('edu')),
      visit('later', '2026-12-20', { status: 'CONFIRMED', price: 80 }),
      visit('other', '2026-12-10', {
        businessId: B, client: { ...client('zeca'), businessId: B },
        service: { ...service, businessId: B }, professional: { businessId: B, name: 'X' }, price: 999,
      }),
    ],
  });
});

it('soma só o período e o estabelecimento, no horário de Brasília', async () => {
  const data = await overviewService.get(A, '2026-12-01', '2026-12-14', '2026-12-14');
  expect(data.totals).toMatchObject({ revenue: 140, appointments: 2, averageTicket: 70, newClients: 1 });
  expect(data.previous).toMatchObject({ revenue: 40, appointments: 1 });
  expect(data.chart.points[0]).toEqual({ date: '2026-12-01', total: 40 });
  expect(data.forecast).toEqual({ done: 140, booked: 80, total: 220 });
  expect(data.team).toEqual([expect.objectContaining({ name: 'Rafael', count: 2, revenue: 140 })]);
  expect(data.services.map((s) => [s.name, s.count, s.revenue])).toEqual([['Corte', 2, 80], ['Barba', 1, 60]]);
  expect(data.steps).toEqual({ business: true, services: true, team: false, appointment: true, whatsapp: false });
  expect(writes).toHaveLength(0);
});

it('lista quem chamar, sem bloqueado, avulso, de fora ou já marcado', async () => {
  const { toCall } = await overviewService.get(A, '2026-12-01', '2026-12-14', '2026-12-14');
  expect(toCall.list.map((c) => [c.name, c.reason])).toEqual([
    ['bia', 'Faz aniversário hoje'],
    ['caio', 'Hora de voltar: corte há 24 dias'],
    ['duda', 'Sumido há 74 dias'],
  ]);
});

it('agrupa por dia, semana ou mês conforme o tamanho do período', () => {
  expect(series('2026-12-01', '2026-12-07', []).points).toHaveLength(7);
  expect(series('2026-10-01', '2026-11-30', []).step).toBe('week');
  expect(series('2026-01-01', '2026-12-31', []).points).toHaveLength(12);
});

it.each(['', '?from=2026-12-10&to=2026-12-01', '?from=2026-02-30&to=2026-03-01', '?from=2024-01-01&to=2026-01-01'])(
  'recusa período inválido %s',
  async (query) => {
    expect((await request('GET', '/api/analytics/overview' + query)).status).toBe(400);
  },
);
