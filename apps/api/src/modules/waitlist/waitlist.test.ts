import { beforeEach, expect, it } from 'vitest';
import { A, B, db, prisma, queued, request, seed, writes, workers, whatsapp } from '../../test/tenant';

function entry(businessId: string) {
  const suffix = businessId.slice(-1);
  const client = { businessId, id: 'client000' + suffix };
  const service = { businessId, id: 'cservice0' + suffix };
  const professional = { businessId, id: 'cprof0000' + suffix };
  return {
    id: 'wait-' + businessId, businessId, client, service, professional, status: 'WAITING',
    clientId: client.id, serviceId: service.id, professionalId: professional.id,
    desiredDate: new Date('2026-01-01'),
  };
}

const a = entry(A);
const b = entry(B);
const own = { clientId: a.clientId, serviceId: a.serviceId, professionalId: a.professionalId, desiredDate: '2026-01-02' };

beforeEach(() => {
  seed({
    user: [a.professional, b.professional],
    client: [a.client, b.client],
    service: [a.service, b.service],
    appointment: [{ ...a, id: 'appointment-A' }, { ...b, id: 'appointment-B' }],
    waitlist: [a, b],
  });
});

it.each([
  ['POST', '', { ...own, clientId: b.clientId }],
  ['POST', '', { ...own, professionalId: b.professionalId }],
  ['POST', '', { ...own, serviceId: b.serviceId }],
  ['POST', '/' + a.id + '/convert', { appointmentId: 'appointment-B' }],
  ['POST', '/' + b.id + '/convert', { appointmentId: 'appointment-A' }],
  ['POST', '/' + a.id + '/convert', {}],
  ['GET', '/' + b.id, undefined],
  ['DELETE', '/' + b.id, undefined],
] as const)('bloqueia %s /waitlist%s %j sem gravar', async (method, path, body) => {
  expect((await request(method, '/api/waitlist' + path, body)).status).toBe(404);
  expect(writes).toHaveLength(0);
  expect(queued).not.toHaveBeenCalled();
});

it('adiciona os dados de A e limita a contagem e o destino ao token', async () => {
  const result = await request('POST', '/api/waitlist', own);
  expect(result.status).toBe(201);
  expect(result.body.data).toMatchObject({ businessId: A, clientId: a.clientId });
  expect(prisma.waitlist.count).toHaveBeenCalledWith({
    where: { clientId: a.clientId, businessId: A, status: 'WAITING' },
  });
});

it('lista e consulta somente entradas com referências da própria barbearia', async () => {
  db.waitlist.push({ ...a, id: 'legacy', client: b.client, clientId: b.clientId });
  expect((await request('GET', '/api/waitlist')).body.data).toEqual([expect.objectContaining({ id: a.id })]);
  expect((await request('GET', '/api/waitlist/' + a.id)).body.data.id).toBe(a.id);
  expect((await request('GET', '/api/waitlist/legacy')).status).toBe(404);
  expect(writes).toHaveLength(0);
});

it('limita estatística e demanda à barbearia A', async () => {
  const stats = await request('GET', '/api/waitlist/stats');
  expect(stats.body.data.waiting).toBe(1);
  const demand = await request('GET', '/api/waitlist/demand?startDate=2025-01-01&endDate=2027-01-01');
  expect(demand.body.data).toEqual([expect.objectContaining({ count: 1 })]);
});

it.each([
  ['POST', '/convert', { appointmentId: 'appointment-A' }, 'CONVERTED'],
  ['DELETE', '', undefined, 'CANCELLED'],
] as const)('%s na entrada de A altera somente A', async (method, suffix, body, status) => {
  expect((await request(method, '/api/waitlist/' + a.id + suffix, body)).status).toBe(200);
  expect(db.waitlist[0].status).toBe(status);
  expect(db.waitlist[1]).toEqual(b);
  expect(writes[0].args.where).toMatchObject({ id: a.id, businessId: A });
});

it('fila não avisa cliente de B por entrada ou vínculo antigo', async () => {
  seed({ business: [{ id: A, whatsappConnected: true, whatsappInstanceId: 'teste' }] });
  db.waitlist.push({ ...a, id: 'legado', client: { ...b.client }, clientId: b.client.id });
  for (const row of db.waitlist) {
    row.status = 'NOTIFIED';
    row.client.phone = row.client.businessId;
  }
  const notify = (entryId: string) => workers['waitlist-notify']({
    data: { businessId: A, entryId, slotTime: '2026-01-03T15:00:00Z' },
  });
  await notify(b.id);
  await notify('legado');
  expect(whatsapp.sendText).not.toHaveBeenCalled();
  await notify(a.id);
  expect(whatsapp.sendText).toHaveBeenCalledWith(expect.objectContaining({ number: A }));
  expect(writes).toHaveLength(0);
});
