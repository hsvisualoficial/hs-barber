import { beforeEach, expect, it } from 'vitest';
import { A, B, db, request, seed, writes, queued, prisma, workers, whatsapp } from '../../test/tenant';

const serviceA = { id: 'cservice0a', businessId: A };
const serviceB = { id: 'cservice0b', businessId: B };
const input = { type: 'RETURN_REMINDER', template: 'Olá!', serviceId: serviceA.id };

beforeEach(() => {
  seed({
    service: [serviceA, serviceB],
    automation: [
      { id: 'a', businessId: A, isActive: true, ...input, service: serviceA },
      { id: 'b', businessId: B, isActive: true, ...input, serviceId: serviceB.id, service: serviceB },
    ],
  });
});

it.each([
  ['POST', '', { ...input, businessId: B }],
  ['POST', '', { ...input, serviceId: serviceB.id }],
  ['PUT', '/a', { serviceId: serviceB.id }],
  ['PUT', '/b', input],
  ['GET', '/b', undefined],
  ['DELETE', '/b', undefined],
  ['PATCH', '/b/toggle', undefined],
] as const)('recusa %s /automation%s de B sem efeito', async (method, path, data) => {
  expect((await request(method, '/api/automation' + path, data)).status).toBe(404);
  expect(writes).toHaveLength(0);
  expect(queued).not.toHaveBeenCalled();
});

it.each([
  ['POST', '', 201], ['PUT', '/a', 200], ['PATCH', '/a/toggle', 200], ['DELETE', '/a', 200],
] as const)('limita %s /automation%s a A inclusive na escrita', async (method, path, status) => {
  const response = await request(method, '/api/automation' + path, input);
  expect(response.status).toBe(status);
  expect(writes).toHaveLength(1);
  expect(writes[0].args.where).toMatchObject({ id: 'a', businessId: A });
  expect(db.automation.find(row => row.id === 'b')?.isActive).toBe(true);
});

it('cria automação para A usando o token', async () => {
  const result = await request('POST', '/api/automation', { ...input, type: 'BIRTHDAY' });
  expect(result.status).toBe(201);
  expect(result.body.data).toMatchObject({ businessId: A, serviceId: serviceA.id });
});

it('lista, consulta e calcula estatísticas sem expor serviços ou clientes de B', async () => {
  db.automation.push({ id: 'antiga', businessId: A, serviceId: serviceB.id, service: serviceB });
  expect((await request('GET', '/api/automation')).body.data.map((r: { id: string }) => r.id)).toEqual(['a']);
  expect((await request('GET', '/api/automation/stats')).body.data.automations).toBe(1);
  expect((await request('GET', '/api/automation/a')).body.data.id).toBe('a');
  expect(prisma.automation.findFirst.mock.calls[0][0].include.logs.where).toEqual({ client: { businessId: A } });
  expect((await request('GET', '/api/automation/antiga')).status).toBe(404);
  expect(writes).toHaveLength(0);
});

it('inicializa os modelos de A sem gravar em B', async () => {
  expect((await request('POST', '/api/automation/initialize')).status).toBe(200);
  expect(writes.length).toBeGreaterThan(0);
  expect(writes.every(w => w.args.data.businessId === A)).toBe(true);
});

it('impede exclusão em cascata de histórico ligado a cliente de B', async () => {
  db.automation[0].logs = [{ client: { businessId: B } }];
  expect((await request('DELETE', '/api/automation/a')).status).toBe(404);
  expect(writes).toHaveLength(0);
});

it('fila revalida cliente, serviço e atendimento antes de enviar', async () => {
  const client = { id: 'ca', businessId: A, phone: 'A' };
  const appointment = { id: 'aa', businessId: A, professional: { businessId: A }, client, clientId: client.id, service: serviceA };
  const log = {
    client, clientId: client.id, automation: db.automation[0], status: 'PENDING',
    appointmentId: appointment.id, scheduledFor: new Date(0),
  };
  seed({
    business: [{ id: A, whatsappConnected: true, whatsappInstanceId: 'teste' }],
    appointment: [appointment, { ...appointment, id: 'ab', businessId: B }],
    automationLog: [
      { ...log, id: 'clienteB', client: { ...client, businessId: B, phone: 'B' } },
      { ...log, id: 'servicoB', automation: { ...log.automation, service: serviceB, serviceId: serviceB.id } },
      { ...log, id: 'atendimentoB', appointmentId: 'ab' },
      { ...log, id: 'valido' },
    ],
  });
  await workers['automation-process']({ data: { type: 'process_pending' } });
  expect(whatsapp.sendText).toHaveBeenCalledTimes(1);
  expect(whatsapp.sendText).toHaveBeenCalledWith(expect.objectContaining({ number: 'A' }));
  expect(db.automationLog.map(row => row.status)).toEqual(['FAILED', 'FAILED', 'FAILED', 'SENT']);
  expect(writes.every(w => w.args.where.automation.businessId === A)).toBe(true);
});
