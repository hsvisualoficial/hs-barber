import { beforeEach, expect, it } from 'vitest';
import { A, B, prisma, queued, request, seed, writes } from '../../test/tenant';

beforeEach(() => {
  const today = new Date();
  const inactive = new Date(today.getTime() - 120 * 86400000);
  const client = { businessId: A, phone: 'A', birthDate: today, lastVisitAt: inactive, totalAppointments: 1 };
  const otherClient = { ...client, businessId: B, phone: 'B' };
  const appointment = {
    businessId: A, status: 'COMPLETED', startTime: today, client, serviceId: 'sA', professionalId: 'pA',
    service: { businessId: A, name: 'Serviço A', price: 50 },
    professional: { businessId: A, name: 'Profissional A' },
  };
  const other = {
    ...appointment, businessId: B, client: otherClient, serviceId: 'sB', professionalId: 'pB',
    service: { businessId: B, name: 'Serviço B', price: 100 },
    professional: { businessId: B, name: 'Profissional B' },
  };
  seed({
    business: [{ id: A, name: 'A' }, { id: B, name: 'B' }],
    client: [client, otherClient],
    appointment: [appointment, other, { ...appointment, service: other.service }, { ...appointment, professional: other.professional }],
  });
});

it('painel de A ignora atendimentos de B e vínculos antigos incorretos', async () => {
  const dashboard = await request('GET', '/api/analytics/dashboard');
  expect(dashboard.body.data.today).toMatchObject({ appointments: 1, revenue: 50 });
  expect(dashboard.body.data.month.topServices).toEqual([{ name: 'Serviço A', count: 1 }]);
  expect(writes).toHaveLength(0);
});

it.each(['services', 'professionals', 'revenue'])('relatório de %s inclui só A', async report => {
  const result = await request('GET', '/api/analytics/reports/' + report + '?startDate=2020-01-01&endDate=2100-01-01');
  expect(result.status).toBe(200);
  expect(result.body.data.daily || result.body.data).toEqual([expect.objectContaining({ revenue: 50 })]);
  expect(writes).toHaveLength(0);
});

it('a retenção compara apenas visitas feitas na barbearia A', async () => {
  const { body } = await request('GET', '/api/analytics/reports/retention');
  expect(body.data.totalClients).toBe(1);
  const visits = prisma.client.count.mock.calls.filter(([args]: any) => args.where.appointments);
  expect(visits).toHaveLength(2);
  for (const [args] of visits) expect(args.where.appointments.some.businessId).toBe(A);
});

it.each(['birthday', 'reactivation'])('campanha %s só enfileira o telefone de A', async type => {
  const { body } = await request('POST', '/api/analytics/campaigns/' + type, {});
  expect(body.data.sentCount).toBe(1);
  expect(queued).toHaveBeenCalledTimes(1);
  expect(queued).toHaveBeenCalledWith('send-message', expect.objectContaining({ businessId: A, phone: 'A' }));
  expect(writes).toHaveLength(0);
});
