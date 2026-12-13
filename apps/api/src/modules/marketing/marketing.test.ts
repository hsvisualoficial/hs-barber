import { beforeEach, expect, it } from 'vitest';
import { A, B, db, prisma, queued, request, seed, writes, workers, whatsapp } from '../../test/tenant';

function records(businessId: string) {
  const suffix = businessId.slice(-1);
  const client = { id: 'client000' + suffix, businessId, name: 'Cliente ' + suffix };
  const professional = { id: 'cprof0000' + suffix, businessId, name: 'Prof ' + suffix };
  const service = { id: 'cservice0' + suffix, businessId, isActive: true, name: 'Serviço ' + suffix };
  const appointment = {
    id: 'cappointment' + suffix, businessId, client, professional, service,
    clientId: client.id, professionalId: professional.id, serviceId: service.id,
  };
  const rating = {
    businessId, id: 'rating' + suffix, appointment, client, professional, rating: 5,
    clientId: client.id, professionalId: professional.id, appointmentId: appointment.id,
  };
  const campaign = { id: 'campaign' + suffix, businessId, status: 'DRAFT', recipients: [{ client }] };
  const recipient = { id: 'recipient' + suffix, client, campaignId: campaign.id, campaign, sentAt: null, failed: false };
  const suggestion = { id: 'suggestion' + suffix, businessId, isRead: false, isActioned: false, dismissedAt: null };
  const template = {
    id: 'template' + suffix, businessId, isActive: true, name: 'Modelo ' + suffix,
    category: 'WHATSAPP', content: 'Olá {{nome}}!', variables: ['nome'],
  };
  return { client, professional, service, appointment, rating, campaign, recipient, suggestion, template };
}
const a = records(A);
const b = records(B);
const campaign = { name: 'Campanha', message: 'Mensagem de teste', segmentType: 'CUSTOM' };
const rating = { clientId: a.client.id, professionalId: a.professional.id, appointmentId: a.appointment.id, rating: 5 };

beforeEach(() => {
  seed({
    business: [{ id: A }, { id: B }],
    client: [a.client, b.client],
    service: [a.service, b.service],
    user: [a.professional, b.professional],
    appointment: [a.appointment, b.appointment],
    clientRating: [a.rating, b.rating],
    campaign: [a.campaign, b.campaign],
    campaignRecipient: [a.recipient, b.recipient],
    marketingSuggestion: [a.suggestion, b.suggestion],
    contentTemplate: [a.template, b.template],
  });
});

it.each([
  ['POST', '/campaigns', { ...campaign, customFilter: { services: [a.service.id, b.service.id] } }],
  ['POST', '/campaigns', { ...campaign, customFilter: { professionals: [b.professional.id] } }],
  ['PUT', '/campaigns/campaignA', { ...campaign, customFilter: { services: [b.service.id] } }],
  ['PUT', '/campaigns/campaignA', { ...campaign, customFilter: { professionals: [b.professional.id] } }],
  ['GET', '/campaigns/campaignB', undefined],
  ['PUT', '/campaigns/campaignB', campaign],
  ['DELETE', '/campaigns/campaignB', undefined],
  ['POST', '/campaigns/campaignB/start', {}],
  ['POST', '/ratings', { ...rating, clientId: b.client.id }],
  ['POST', '/ratings', { ...rating, professionalId: b.professional.id }],
  ['POST', '/ratings', { ...rating, appointmentId: b.appointment.id }],
  ['POST', '/ratings', { ...rating, clientId: b.client.id, professionalId: b.professional.id, appointmentId: b.appointment.id }],
  ['GET', '/ratings?clientId=' + b.client.id, undefined],
  ['GET', '/ratings?professionalId=' + b.professional.id, undefined],
  ['PUT', '/suggestions/suggestionB/read', {}],
  ['PUT', '/suggestions/suggestionB/action', {}],
  ['DELETE', '/suggestions/suggestionB', undefined],
  ['GET', '/templates/templateB', undefined],
  ['PUT', '/templates/templateB', { name: 'Atualizado' }],
  ['DELETE', '/templates/templateB', undefined],
  ['POST', '/templates/templateB/duplicate', {}],
  ['POST', '/templates/templateB/fill', { variables: {} }],
] as const)('bloqueia %s /marketing%s %j sem gravar ou enfileirar', async (method, path, data) => {
  expect((await request(method, '/api/marketing' + path, data)).status).toBe(404);
  expect(writes).toHaveLength(0);
  expect(queued).not.toHaveBeenCalled();
});

it('cria campanha de A apenas com referências e destinatários de A', async () => {
  const customFilter = { services: [a.service.id], professionals: [a.professional.id] };
  const result = await request('POST', '/api/marketing/campaigns', { ...campaign, customFilter });
  expect(result.status).toBe(201);
  expect(result.body.data).toMatchObject({ businessId: A, customFilter, recipients: { create: [{ clientId: a.client.id }] } });
});

it('lista, detalha e altera campanha de A', async () => {
  const path = '/api/marketing/campaigns';
  expect((await request('GET', path)).body.data).toEqual([a.campaign]);
  expect((await request('GET', path + '/campaignA')).body.data).toEqual(a.campaign);
  expect((await request('GET', path + '/stats')).body.data.total).toBe(1);
  expect((await request('PUT', path + '/campaignA', campaign)).body.data.name).toBe(campaign.name);
  expect(writes[0].args.where.businessId).toBe(A);
});

it('exclui somente a campanha e os destinatários de A', async () => {
  expect((await request('DELETE', '/api/marketing/campaigns/campaignA')).status).toBe(200);
  expect(db.campaignRecipient).toEqual([b.recipient]);
  expect(db.campaign).toEqual([b.campaign]);
  expect(writes[0].args.where.campaign.businessId).toBe(A);
  expect(writes[1].args.where.businessId).toBe(A);
});

it('inicia campanha só para o público de A', async () => {
  expect((await request('POST', '/api/marketing/campaigns/campaignA/start')).status).toBe(200);
  expect(writes[0].args.where.businessId).toBe(A);
  expect(queued).toHaveBeenCalledTimes(1);
  expect(queued).toHaveBeenCalledWith(expect.any(String), {
    businessId: A, recipientId: a.recipient.id, campaignId: a.campaign.id,
  }, expect.any(Object));
});

it('recusa iniciar campanha antiga de A com destinatário de B', async () => {
  db.campaign[0].recipients.push({ client: b.client });
  expect((await request('POST', '/api/marketing/campaigns/campaignA/start')).status).toBe(404);
  expect(writes).toHaveLength(0);
  expect(queued).not.toHaveBeenCalled();
});

it('aceita avaliação do atendimento de A e limita a verificação de duplicidade', async () => {
  db.clientRating = [b.rating];
  const result = await request('POST', '/api/marketing/ratings', rating);
  expect(result.status).toBe(201);
  expect(result.body.data).toMatchObject({ ...rating, businessId: A });
  expect(prisma.clientRating.findUnique.mock.calls[0][0].where.businessId).toBe(A);
});

it('limita avaliações, filtros, nomes e estatísticas aos vínculos da própria barbearia', async () => {
  db.clientRating.push({ ...a.rating, id: 'antiga', appointment: b.appointment });
  const path = '/api/marketing/ratings';
  const result = await request('GET', path + '?clientId=' + a.client.id + '&professionalId=' + a.professional.id);
  expect(result.body.data).toEqual([a.rating]);
  expect((await request('GET', path + '/stats')).body.data.totalRatings).toBe(1);
  expect(prisma.user.findMany.mock.calls[0][0].where.businessId).toBe(A);
  expect(writes).toHaveLength(0);
});

it('segmentos, horários e sugestões usam A', async () => {
  const base = '/api/marketing/';
  expect((await request('GET', base + 'segments')).body.data.all).toBe(1);
  expect((await request('GET', base + 'segments/ALL/clients')).body.data).toEqual([a.client]);
  expect((await request('GET', base + 'idle-slots')).body.data).toEqual([]);
  expect((await request('GET', base + 'suggestions')).body.data).toEqual([a.suggestion]);
  expect((await request('GET', base + 'suggestions/counts')).body.data.total).toBe(1);
  expect(writes).toHaveLength(0);
});

it('gera sugestões com consultas de demanda e gravações restritas a A', async () => {
  expect((await request('POST', '/api/marketing/suggestions/generate')).status).toBe(200);
  expect(prisma.appointment.count.mock.calls[0][0].where.businessId).toBe(A);
  expect(prisma.appointment.findFirst.mock.calls[0][0].where.businessId).toBe(A);
  expect(writes[0].args.where.businessId).toBe(A);
  expect(writes[1].args.data.businessId).toBe(A);
});

it.each([
  ['PUT', '/read', 'isRead'], ['PUT', '/action', 'isActioned'], ['DELETE', '', 'dismissedAt'],
])('%s /suggestions/:id%s de A só afeta A', async (method, suffix, field) => {
  expect((await request(method, '/api/marketing/suggestions/suggestionA' + suffix)).status).toBe(200);
  expect(db.marketingSuggestion[0][field]).toBeTruthy();
  expect(db.marketingSuggestion[1]).toEqual(b.suggestion);
  expect(writes[0].args.where).toEqual({ id: a.suggestion.id, businessId: A });
});

it('consulta, preenche, copia, cria e edita modelos próprios', async () => {
  const path = '/api/marketing/templates';
  const own = path + '/templateA';
  expect((await request('GET', path)).body.data).toEqual([a.template]);
  expect((await request('GET', path + '/category/WHATSAPP')).body.data).toEqual([expect.objectContaining(a.template)]);
  expect((await request('GET', path + '/stats')).body.data.total).toBe(1);
  expect((await request('GET', own)).body.data).toEqual(a.template);
  const fill = await request('POST', own + '/fill', { variables: { nome: 'Ana' } });
  expect(fill.body.data.filled).toBe('Olá Ana!');
  expect((await request('POST', own + '/duplicate', {})).body.data.businessId).toBe(A);
  expect((await request('POST', path, a.template)).body.data.businessId).toBe(A);
  expect((await request('PUT', own, { name: 'Meu modelo' })).body.data.name).toBe('Meu modelo');
  expect((await request('DELETE', own)).status).toBe(200);
  expect(db.contentTemplate[0]).toEqual(b.template);
  expect(writes.every(w => (w.args.where || w.args.data).businessId === A)).toBe(true);
});

it('modelo global permite consulta e cópia sem alterar o original', async () => {
  db.contentTemplate.push({ ...a.template, id: 'global', businessId: null });
  const path = '/api/marketing/templates/global';
  expect((await request('PUT', path, { name: 'Substituir' })).status).toBe(404);
  expect((await request('DELETE', path)).status).toBe(404);
  expect(writes).toHaveLength(0);
  expect((await request('GET', path)).body.data.businessId).toBeNull();
  expect((await request('POST', path + '/duplicate', {})).body.data.businessId).toBe(A);
});

it('fila confere barbearia, campanha e destinatário antes do envio e da gravação', async () => {
  seed({ business: [{ id: A, whatsappConnected: true, whatsappInstanceId: 'teste' }] });
  db.campaignRecipient.push({ ...a.recipient, id: 'legado', client: { ...b.client } });
  for (const row of db.campaignRecipient) {
    row.campaign = { ...row.campaign, status: 'SENDING', message: 'Mensagem' };
    row.client.phone = row.client.businessId;
  }
  const send = (campaignId: string, recipientId: string) => workers['campaign-message']({
    data: { campaignId, recipientId, businessId: A },
  });
  await send(b.campaign.id, b.recipient.id);
  await send(b.campaign.id, a.recipient.id);
  await send(a.campaign.id, 'legado');
  expect(writes).toHaveLength(0);
  expect(whatsapp.sendText).not.toHaveBeenCalled();
  await send(a.campaign.id, a.recipient.id);
  expect(whatsapp.sendText).toHaveBeenCalledWith(expect.objectContaining({ number: A }));
  expect(writes[0].args.where.campaign.businessId).toBe(A);
  expect(writes[1].args.where.businessId).toBe(A);
});

it('envio agendado só enfileira destinatários do estabelecimento da campanha', async () => {
  Object.assign(db.campaign[0], { status: 'SCHEDULED', scheduledFor: new Date(0) });
  await workers['campaign-schedule']({ data: { type: 'check_scheduled' } });
  expect(writes[0].args.where.businessId).toBe(A);
  expect(queued).toHaveBeenCalledTimes(1);
  expect(queued.mock.calls[0][1]).toEqual({ businessId: A, campaignId: a.campaign.id, recipientId: a.recipient.id });
});
