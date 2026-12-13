import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, prisma, request, seed, writes } from '../../test/tenant';

const base = '/api/loyalty';
const rewardInput = { type: 'FREE_SERVICE', name: 'Corte', pointsCost: 20 };

function fixture(businessId: string, tag: string) {
  const client = { id: 'cliente-' + tag, businessId };
  const program = {
    id: 'programa-' + tag, businessId, isActive: true, pointsPerReal: 1, pointsExpirationMonths: 12,
  };
  const points = {
    id: 'saldo-' + tag, businessId, clientId: client.id, client, currentPoints: 100,
    currentTier: 'SILVER', totalEarned: 100, totalRedeemed: 0,
  };
  const reward = {
    id: 'premio-' + tag, programId: program.id, program, isActive: true, ...rewardInput,
    validityDays: 30, totalRedemptions: 0,
  };
  const appointment = {
    id: 'agenda-' + tag, businessId, client, professional: { businessId }, service: { businessId },
  };
  return { client, program, points, reward, appointment };
}

beforeEach(() => {
  const a = fixture(A, 'A');
  const b = fixture(B, 'B');
  seed({
    client: [
      a.client, b.client,
      { id: 'novo-A', businessId: A },
      { id: 'novo-B', businessId: B },
      { id: 'terceiro-B', businessId: B },
      { id: 'inconsistente', businessId: A, loyaltyPoints: { businessId: B } },
    ],
    appointment: [a.appointment, b.appointment],
    loyaltyProgram: [{ ...a.program, rewards: [a.reward] }, { ...b.program, rewards: [b.reward] }],
    loyaltyPoints: [
      a.points, b.points,
      { ...a.points, id: 'saldo-invalido', client: { id: 'terceiro-B', businessId: B }, clientId: 'terceiro-B' },
    ],
    loyaltyReward: [
      a.reward, b.reward,
      { ...a.reward, id: 'premio-invalido', productId: 'item-B', product: { businessId: B } },
    ],
    loyaltyRedemption: [
      { id: 'cupom-A', loyaltyPoints: a.points, client: a.client, reward: a.reward },
      { id: 'cupom-B', loyaltyPoints: b.points, client: b.client, reward: b.reward },
      { id: 'cupom-invalido', loyaltyPoints: a.points, client: a.client, reward: b.reward },
    ],
    product: [{ id: 'item-A', businessId: A }, { id: 'item-B', businessId: B }],
    service: [{ id: 'servico-A', businessId: A }, { id: 'servico-B', businessId: B }],
  });
});

describe('Fidelidade da barbearia A', () => {
  it.each<[string, string, unknown?]>([
    ['GET', '/clients/cliente-B/points'],
    ['GET', '/clients/novo-B/points'],
    ['GET', '/clients/inconsistente/points'],
    ['POST', '/clients/cliente-B/points/add', { amount: 10 }],
    ['POST', '/clients/novo-B/points/add', { amount: 10 }],
    ['POST', '/clients/novo-A/points/add', { amount: 10, appointmentId: 'agenda-B' }],
    ['POST', '/clients/cliente-B/redeem/premio-A'],
    ['POST', '/clients/terceiro-B/redeem/premio-A'],
    ['POST', '/clients/cliente-A/redeem/premio-B'],
    ['POST', '/clients/cliente-A/redeem/premio-invalido'],
    ['POST', '/rewards', { ...rewardInput, serviceId: 'servico-B' }],
    ['POST', '/rewards', { ...rewardInput, programId: 'programa-B' }],
    ['POST', '/rewards', { ...rewardInput, productId: 'item-B', type: 'FREE_PRODUCT' }],
    ['POST', '/program', { id: 'programa-B', pointsPerReal: 4 }],
    ['POST', '/program', { businessId: B, pointsPerReal: 4 }],
    ['POST', '/program', { rewards: { connect: { id: 'premio-B' } } }],
    ['POST', '/program', { business: { connect: { id: B } } }],
  ])('recusa %s %s %j sem gravar', async (method, path, body) => {
    const response = await request(method, base + path, body);
    expect(response.status).toBe(404);
    expect(writes).toHaveLength(0);
  });

  it('consulta saldo de A e limita os resgates ao programa de A', async () => {
    const response = await request('GET', base + '/clients/cliente-A/points');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ id: 'saldo-A', currentPoints: 100 });
    expect(prisma.loyaltyPoints.findUnique.mock.calls[0][0].include.redemptions.where).toMatchObject({
      clientId: 'cliente-A', reward: { program: { businessId: A } },
    });
    expect(writes).toHaveLength(0);
  });

  it('abre saldo de A somente se o cliente pertence a A', async () => {
    const response = await request('GET', base + '/clients/novo-A/points');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ businessId: A, clientId: 'novo-A' });
    expect(writes).toHaveLength(1);
  });

  it('adiciona pontos por agendamento de A sem tocar no saldo de B', async () => {
    const response = await request('POST', base + '/clients/cliente-A/points/add', {
      amount: 10, appointmentId: 'agenda-A',
    });
    expect(response.status).toBe(200);
    expect(db.loyaltyPoints[0].currentPoints).toBe(110);
    expect(db.loyaltyPoints[1].currentPoints).toBe(100);
    expect(db.loyaltyTransaction[0]).toMatchObject({ loyaltyPointsId: 'saldo-A', appointmentId: 'agenda-A' });
  });

  it('resgata prêmio de A para cliente de A', async () => {
    const response = await request('POST', base + '/clients/cliente-A/redeem/premio-A');
    expect(response.status).toBe(200);
    expect(db.loyaltyPoints[0].currentPoints).toBe(80);
    expect(db.loyaltyPoints[1].currentPoints).toBe(100);
    expect(db.loyaltyReward[0].totalRedemptions).toBe(1);
    expect(db.loyaltyReward[1].totalRedemptions).toBe(0);
    expect(db.loyaltyRedemption.at(-1)).toMatchObject({ clientId: 'cliente-A', rewardId: 'premio-A' });
  });

  it.each([
    { serviceId: 'servico-A', type: 'FREE_SERVICE' },
    { productId: 'item-A', type: 'FREE_PRODUCT' },
  ])('cadastra prêmio de A por %j', async (data) => {
    const response = await request('POST', base + '/rewards', { ...rewardInput, ...data });
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ ...data, programId: 'programa-A' });
  });

  it('consulta o programa e os prêmios de A e atualiza apenas a configuração permitida', async () => {
    const program = await request('GET', base + '/program');
    const rewards = await request('GET', base + '/rewards');
    expect(program.status).toBe(200);
    expect(program.body.id).toBe('programa-A');
    expect(rewards.status).toBe(200);
    expect(rewards.body).toMatchObject([{ id: 'premio-A' }]);
    const response = await request('POST', base + '/program', {
      id: 'programa-A', pointsPerReal: 3,
    });
    expect(response.status).toBe(200);
    expect(db.loyaltyProgram[0]).toMatchObject({ businessId: A, pointsPerReal: 3 });
    expect(db.loyaltyProgram[1]).toMatchObject({ businessId: B, pointsPerReal: 1 });
  });

  it('não mistura clientes, prêmios ou saldos de B nas estatísticas de A', async () => {
    const response = await request('GET', base + '/stats');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      stats: { totalClients: 1, totalPointsActive: 100 },
      tierDistribution: { SILVER: 1 },
      recentRedemptions: [{ id: 'cupom-A' }],
    });
  });
});
