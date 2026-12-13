import { beforeEach, expect, it } from 'vitest';
import { A, B, db, prisma, queued, request, seed, writes } from '../../test/tenant';

function records(businessId: string) {
  const suffix = businessId.slice(-1);
  const professional = { businessId, id: 'cprof0000' + suffix, commission: 50, name: 'Prof ' + suffix };
  const client = { businessId, id: 'client000' + suffix, totalSpent: 0 };
  const service = { businessId, id: 'cservice0' + suffix };
  const appointment = {
    businessId, id: 'cappointment' + suffix, professional, client, service,
    professionalId: professional.id, serviceId: service.id, clientId: client.id,
  };
  const payment = {
    businessId, id: 'cpayment0' + suffix, appointment, client, professional, registeredBy: professional,
    appointmentId: appointment.id, professionalId: professional.id, commissionPayoutId: null,
    status: 'COMPLETED', paidAt: new Date('2026-01-05'), commissionAmount: 15, finalAmount: 30,
  };
  const payout = { id: 'payout' + suffix, businessId, professional, professionalId: professional.id, status: 'PENDING' };
  const config = { id: 'config' + suffix, businessId, professional, professionalId: professional.id, serviceId: null, rate: 50 };
  const date = new Date('2026-01-05T12:00:00Z');
  date.setHours(0, 0, 0, 0);
  const cash = { id: 'cash' + suffix, businessId, date, isClosed: false };
  return { professional, client, service, appointment, payment, payout, config, cash };
}

const a = records(A);
const b = records(B);
const configInput = { professionalId: a.professional.id, serviceId: a.service.id, rate: 42 };
const payoutInput = { professionalId: a.professional.id, paymentIds: [a.payment.id] };
const period = '?startDate=2026-01-01&endDate=2026-02-01';

beforeEach(() => {
  seed({
    user: [a.professional, b.professional, { id: 'user-A', businessId: A }],
    client: [a.client, b.client],
    service: [a.service, b.service],
    appointment: [a.appointment, b.appointment],
    payment: [a.payment, b.payment],
    commissionConfig: [a.config, b.config],
    commissionPayout: [a.payout, b.payout],
    cashRegister: [a.cash, b.cash],
  });
});

it.each([
  ['POST', '/payments', { appointmentId: b.appointment.id, amount: 30, method: 'PIX' }],
  ['POST', '/commissions/configs', { ...configInput, professionalId: b.professional.id }],
  ['POST', '/commissions/configs', { ...configInput, serviceId: b.service.id }],
  ['DELETE', '/commissions/configs/' + b.config.id, undefined],
  ['POST', '/commissions/payouts', { ...payoutInput, professionalId: b.professional.id }],
  ['POST', '/commissions/payouts', { ...payoutInput, paymentIds: [a.payment.id, b.payment.id] }],
  ['POST', '/commissions/payouts/' + b.payout.id + '/pay', {}],
  ['GET', '/commissions/payouts/' + b.payout.id, undefined],
  ['DELETE', '/commissions/payouts/' + b.payout.id, undefined],
  ['GET', '/commissions/payouts?professionalId=' + b.professional.id, undefined],
  ['GET', '/payments?professionalId=' + b.professional.id, undefined],
  ['GET', '/commissions/pending/' + b.professional.id, undefined],
  ['GET', '/commissions/summary/' + b.professional.id, undefined],
  ['GET', '/earnings/' + b.professional.id, undefined],
] as const)('bloqueia %s /finance%s %j sem gravar', async (method, path, body) => {
  expect((await request(method, '/api/finance' + path, body)).status).toBe(404);
  expect(writes).toHaveLength(0);
  expect(queued).not.toHaveBeenCalled();
});

it.each(['client', 'service', 'professional'] as const)('recusa pagamento de atendimento de A vinculado a %s de B', async field => {
  db.appointment[0][field] = b[field];
  db.appointment[0][field + 'Id'] = b[field].id;
  db.payment = [];
  const result = await request('POST', '/api/finance/payments', { appointmentId: a.appointment.id, amount: 30, method: 'PIX' });
  expect(result.status).toBe(404);
  expect(writes).toHaveLength(0);
});

it('paga atendimento de A sem usar pagamento de B ligado por engano ao mesmo atendimento', async () => {
  db.payment = [{ ...b.payment, appointmentId: a.appointment.id }];
  const result = await request('POST', '/api/finance/payments', { appointmentId: a.appointment.id, amount: 30, method: 'PIX' });
  expect(result.status).toBe(201);
  expect(result.body.data).toMatchObject({ businessId: A, clientId: a.client.id, professionalId: a.professional.id });
  expect(prisma.client.update.mock.calls[0][0].where).toEqual({ id: a.client.id, businessId: A });
  expect(db.client[0].totalSpent).toBe(30);
  expect(db.client[1].totalSpent).toBe(0);
  expect(db.cashRegister[1]).toEqual(b.cash);
});

it('cadastra e edita taxas e remove somente configuração de A', async () => {
  const path = '/api/finance/commissions/configs';
  expect((await request('GET', path)).body.data).toEqual([expect.objectContaining({ id: a.config.id })]);
  expect((await request('POST', path, configInput)).body.data).toMatchObject({ businessId: A, ...configInput });
  expect((await request('POST', path, { professionalId: a.professional.id, rate: 45 })).body.data.rate).toBe(45);
  expect((await request('DELETE', path + '/' + a.config.id)).status).toBe(200);
  expect(db.commissionConfig[0]).toEqual(b.config);
  expect(prisma.commissionConfig.update.mock.calls[0][0].where.businessId).toBe(A);
  expect(prisma.commissionConfig.delete.mock.calls[0][0].where.businessId).toBe(A);
});

it('limita o vínculo de pagamentos ao criar repasse de A', async () => {
  const result = await request('POST', '/api/finance/commissions/payouts', payoutInput);
  expect(result.status).toBe(201);
  expect(result.body.data).toMatchObject({ businessId: A, professionalId: a.professional.id, totalAmount: 15 });
  expect(db.payment[0].commissionPayoutId).toBe(result.body.data.id);
  expect(db.payment[1].commissionPayoutId).toBeNull();
  expect(prisma.payment.updateMany.mock.calls[0][0].where.businessId).toBe(A);
});

it('cancelamento de A deixa intacto pagamento de B vinculado por engano', async () => {
  for (const payment of db.payment) payment.commissionPayoutId = a.payout.id;
  const result = await request('DELETE', '/api/finance/commissions/payouts/' + a.payout.id);
  expect(result.status).toBe(200);
  expect(db.payment[0].commissionPayoutId).toBeNull();
  expect(db.payment[1].commissionPayoutId).toBe(a.payout.id);
  expect(db.commissionPayout[0].status).toBe('CANCELLED');
  expect(db.commissionPayout[1].status).toBe('PENDING');
  expect(writes.every(w => w.args.where.businessId === A)).toBe(true);
});

it('busca e paga repasse de A mantendo B pendente', async () => {
  const path = '/api/finance/commissions/payouts/' + a.payout.id;
  expect((await request('GET', path)).body.data.id).toBe(a.payout.id);
  expect(prisma.commissionPayout.findFirst.mock.calls[0][0].include.payments.where.businessId).toBe(A);
  expect((await request('POST', path + '/pay', {})).body.data.status).toBe('PAID');
  expect(writes[0].args.where.businessId).toBe(A);
  expect(db.commissionPayout[1].status).toBe('PENDING');
});

it.each([
  ['/payments?professionalId=' + a.professional.id, a.payment.id],
  ['/commissions/payouts?professionalId=' + a.professional.id, a.payout.id],
  ['/commissions/pending/' + a.professional.id, a.payment.id],
  ['/cash-register/history' + period, a.cash.id],
])('lista somente registros de A em %s', async (path, id) => {
  expect((await request('GET', '/api/finance' + path)).body.data).toEqual([expect.objectContaining({ id })]);
  expect(writes).toHaveLength(0);
});

it('ganhos, resumo e relatório consultam profissionais da barbearia A', async () => {
  const earnings = await request('GET', '/api/finance/earnings/' + a.professional.id + period);
  expect(earnings.body.data.totalEarnings).toBe(15);
  const summary = await request('GET', '/api/finance/commissions/summary/' + a.professional.id);
  expect(summary.body.data.pending.amount).toBe(15);
  const report = await request('GET', '/api/finance/report' + period);
  expect(report.body.data.summary.totalRevenue).toBe(30);
  const pending = await request('GET', '/api/finance/commissions/pending');
  expect(pending.body.data).toEqual([expect.objectContaining({ pendingAmount: 15 })]);
  expect(prisma.user.findMany).toHaveBeenCalledTimes(2);
  for (const [args] of prisma.user.findMany.mock.calls) expect(args.where.businessId).toBe(A);
  expect(writes).toHaveLength(0);
});

it('minhas comissões usa usuário e estabelecimento do token', async () => {
  db.payment[0].professionalId = 'user-A';
  const summary = await request('GET', '/api/finance/my/commissions?professionalId=' + b.professional.id);
  expect(summary.body.data.pending.amount).toBe(15);
  const entries = await request('GET', '/api/finance/my/commission-entries');
  expect(entries.body.data.entries).toEqual([expect.objectContaining({ id: a.payment.id })]);
  expect(writes).toHaveLength(0);
});

it('consulta e fecha só o caixa de A na mesma data', async () => {
  const date = '2026-01-05T12:00:00Z';
  const path = '/api/finance/cash-register';
  expect((await request('GET', path + '?date=' + date)).body.data.id).toBe(a.cash.id);
  expect((await request('POST', path + '/close', { date })).body.data.isClosed).toBe(true);
  expect(db.cashRegister[1].isClosed).toBe(false);
  expect(writes[0].args.where.businessId).toBe(A);
});
