import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, prisma, queued, request, seed, writes } from '../../test/tenant';

const base = '/api/professional';
const now = new Date();
const month = now.getMonth() + 1;
const year = now.getFullYear();
const startTime = new Date(year, month - 1, 2);
const goal = { month, year, type: 'REVENUE', targetValue: 1000 };
const badge = { type: 'MILESTONE', name: 'Dez atendimentos' };

function fixture(businessId: string, tag: string) {
  const business = {
    id: businessId, slug: tag, name: tag, whatsappConnected: true, whatsappInstanceId: 'instancia-' + tag,
  };
  const user = {
    id: 'user-' + tag, businessId, business, name: 'Pessoa ' + tag, role: 'PROFESSIONAL', isActive: true,
  };
  const client = {
    id: 'cliente-' + tag, businessId, name: 'Cliente ' + tag, createdAt: startTime,
    totalAppointments: 1, totalSpent: 100,
  };
  const profile = {
    id: 'perfil-' + tag, user, userId: user.id, slug: tag, isPublic: true, referralCode: 'ref-' + tag,
    clientsReferred: 0, badges: [{ name: 'Medalha ' + tag }],
  };
  const appointment = {
    id: 'agenda-' + tag, businessId, professionalId: user.id, clientId: client.id, startTime,
    professional: user, client, service: { businessId }, status: 'COMPLETED',
  };
  const payment = {
    businessId, professionalId: user.id, appointmentId: appointment.id, status: 'COMPLETED', appointment, client, paidAt: startTime,
    finalAmount: 100, commissionAmount: 10,
  };
  const rating = {
    id: 'nota-' + tag, businessId, professionalId: user.id, appointment, client, rating: 5, createdAt: startTime,
  };
  const template = { id: 'modelo-' + tag, businessId, content: 'Conteúdo ' + tag };
  const ranking = { id: 'ranking-' + tag, businessId, userId: user.id, user, month, year };
  return { business, user, client, profile, appointment, payment, rating, template, ranking };
}

beforeEach(() => {
  const a = fixture(A, 'A');
  const b = fixture(B, 'B');
  seed({
    business: [a.business, b.business],
    user: [a.user, b.user],
    client: [a.client, b.client],
    professionalProfile: [a.profile, b.profile],
    appointment: [
      a.appointment, b.appointment,
      { ...b.appointment, professionalId: a.user.id },
      { ...a.appointment, client: b.client, clientId: b.client.id },
    ],
    clientRating: [
      a.rating, b.rating,
      { ...a.rating, id: 'nota-invalida', appointment: b.appointment, rating: 1 },
      { ...a.rating, id: 'nota-alheia', businessId: B, rating: 1 },
    ],
    payment: [
      a.payment, b.payment, { ...a.payment, businessId: B }, { ...a.payment, appointment: b.appointment },
    ],
    professionalRanking: [a.ranking, b.ranking, { ...a.ranking, id: 'invalido', user: b.user, userId: b.user.id }],
    professionalGoal: [
      { ...goal, profileId: a.profile.id, profile: a.profile, businessId: A },
      { ...goal, type: 'APPOINTMENTS', profileId: a.profile.id, profile: a.profile, businessId: B },
    ],
    contentTemplate: [a.template, b.template, { id: 'global', content: 'Comum', businessId: null }],
  });
});

describe('Área profissional da barbearia A', () => {
  it.each<[string, string, unknown?]>([
    ['GET', '/public/B'],
    ['POST', '/public/B/view'],
    ['POST', '/badges/user-B', badge],
    ['POST', '/goals/user-B', goal],
    ['POST', '/ratings/nota-B/respond', { response: 'Obrigado' }],
    ['POST', '/ratings/nota-invalida/respond', { response: 'Obrigado' }],
    ['POST', '/ratings/nota-alheia/respond', { response: 'Obrigado' }],
    ['POST', '/referral/ref-B', { clientId: 'cliente-A' }],
    ['POST', '/referral/ref-A', { clientId: 'cliente-B' }],
    ['POST', '/marketing/send', { clientIds: ['cliente-A', 'cliente-B'], message: 'teste' }],
    ['POST', '/marketing/send', { clientIds: ['cliente-A'], templateId: 'modelo-B' }],
  ])('recusa %s %s %j sem gravar ou enviar', async (method, path, body) => {
    const response = await request(method, base + path, body);
    expect(response.status).toBe(404);
    expect(writes).toHaveLength(0);
    expect(queued).not.toHaveBeenCalled();
  });

  it('consulta e altera somente o perfil de A', async () => {
    const profile = await request('GET', base + '/profile');
    expect(profile.status).toBe(200);
    expect(profile.body.id).toBe('perfil-A');
    expect(prisma.professionalProfile.findUnique.mock.calls[0][0].include.goals.where.businessId).toBe(A);
    expect((await request('PUT', base + '/profile', { bio: 'Biografia' })).status).toBe(200);
    expect(db.professionalProfile[0].bio).toBe('Biografia');
    expect(db.professionalProfile[1].bio).toBeUndefined();
  });

  it.each([['GET', '/profile'], ['PUT', '/profile'], ['GET', '/goals'], ['GET', '/marketing'],
    ['GET', '/marketing/stats']])('recusa %s %s com usuário de outra empresa', async (method, path) => {
    db.professionalProfile[0].user.businessId = B;
    db.user[0].businessId = B;
    const response = await request(method, base + path, method === 'PUT' ? { bio: 'Biografia' } : undefined);
    expect(response.status).toBe(404);
    expect(writes).toHaveLength(0);
  });

  it('exibe o perfil público de A com avaliações e serviços de A', async () => {
    const profile = await request('GET', base + '/public/A');
    expect(profile.status).toBe(200);
    expect(profile.body).toMatchObject({ id: 'perfil-A', ratings: [{ id: 'nota-A' }] });
    const include = prisma.professionalProfile.findUnique.mock.calls[0][0].include;
    expect(include.user.select.services.where).toEqual({ service: { businessId: A } });
    expect((await request('POST', base + '/public/A/view')).status).toBe(200);
  });

  it('limita o painel, pagamentos, avaliações e clientes a A', async () => {
    const response = await request('GET', base + '/dashboard');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      thisMonth: { appointments: 1, revenue: 100, commission: 10, uniqueClients: 1 },
      ratings: { average: 5, total: 1 },
      loyalClients: [{ id: 'cliente-A', visits: 1 }],
      goals: [{ businessId: A }],
      ranking: { id: 'ranking-A' },
    });
  });

  it('consulta e atualiza metas apenas em A', async () => {
    const goals = await request('GET', base + '/goals');
    expect(goals.status).toBe(200);
    expect(goals.body).toMatchObject([{ businessId: A }]);
    const response = await request('POST', base + '/goals/user-A', { ...goal, targetValue: 1500 });
    expect(response.status).toBe(200);
    expect(db.professionalGoal[0].targetValue).toBe(1500);
    expect(db.professionalGoal[1].targetValue).toBe(1000);
  });

  it('calcula o ranking sem faturamento ou clientes de B e lista somente a equipe de A', async () => {
    const ranking = await request('GET', base + '/ranking');
    expect(ranking.status).toBe(200);
    expect(ranking.body).toMatchObject([{ id: 'ranking-A' }]);
    const response = await request('POST', base + '/ranking/calculate', { month, year });
    expect(response.status).toBe(200);
    expect(response.body.count).toBe(1);
    expect(writes).toHaveLength(1);
    expect(db.professionalRanking[0]).toMatchObject({ revenue: 100, appointments: 1, newClients: 1, averageRating: 5 });
    expect(db.professionalRanking[1].revenue).toBeUndefined();
  });

  it('consulta e concede medalha ao perfil de A', async () => {
    const badges = await request('GET', base + '/badges');
    expect(badges.status).toBe(200);
    expect(badges.body).toEqual([{ name: 'Medalha A' }]);
    const response = await request('POST', base + '/badges/user-A', badge);
    expect(response.status).toBe(200);
    expect(db.professionalBadge).toMatchObject([{ ...badge, profileId: 'perfil-A' }]);
  });

  it('responde à avaliação de A', async () => {
    const response = await request('POST', base + '/ratings/nota-A/respond', { response: 'Obrigado' });
    expect(response.status).toBe(200);
    expect(db.clientRating[0].response).toBe('Obrigado');
    expect(db.clientRating[1].response).toBeUndefined();
  });

  it('registra indicação com perfil e cliente de A', async () => {
    const response = await request('POST', base + '/referral/ref-A', { clientId: 'cliente-A' });
    expect(response.status).toBe(200);
    expect(db.professionalProfile[0].clientsReferred).toBe(1);
    expect(db.professionalProfile[1].clientsReferred).toBe(0);
  });

  it('limita links, captação e estatísticas a A', async () => {
    const info = await request('GET', base + '/marketing');
    const clients = await request('GET', base + '/marketing/clients');
    const stats = await request('GET', base + '/marketing/stats');
    expect(info.status).toBe(200);
    expect(info.body.profile.slug).toBe('A');
    expect(clients.status).toBe(200);
    expect(clients.body.clients).toMatchObject([{ id: 'cliente-A' }]);
    expect(prisma.appointment.findFirst.mock.calls[0][0].where.businessId).toBe(A);
    expect(stats.status).toBe(200);
    expect(stats.body.thisMonth.uniqueClients).toBe(1);
  });

  it.each([['modelo-A', 'Conteúdo A...'], ['global', 'Comum...']])(
    'permite o modelo %s para clientes de A', async (templateId, preview) => {
      const response = await request('POST', base + '/marketing/send', {
        clientIds: ['cliente-A'], templateId,
      });
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({ queued: 1, clients: ['Cliente A'], messagePreview: preview });
    }
  );
});
