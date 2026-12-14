import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, prisma, queued, request, seed, writes } from '../../test/tenant';

function booking(businessId: string, suffix: string) {
  const client = { id: 'cclient' + suffix, businessId, name: 'Cliente ' + suffix, phone: '11911111111' };
  const professional = { id: 'cprofessional' + suffix, businessId, name: 'Profissional ' + suffix };
  const service = { id: 'cservice' + suffix, businessId, name: 'Corte', duration: 30, price: 40 };
  return {
    id: 'cappointment' + suffix, businessId, client, professional, service,
    serviceId: service.id, clientId: client.id, professionalId: professional.id,
    startTime: new Date('2035-03-12T15:00:00Z'), endTime: new Date('2035-03-12T15:30:00Z'),
    status: 'PENDING',
  };
}

const own = booking(A, '001');
const other = booking(B, '002');
const body = {
  clientId: own.clientId, professionalId: own.professionalId, serviceId: own.serviceId,
  startTime: '2035-03-12T16:00:00Z',
};
const path = '/api/appointments';

describe('Agendamentos', () => {
  beforeEach(() => {
    seed({
      client: [own.client, other.client], user: [own.professional, other.professional],
      service: [own.service, other.service], appointment: [own, other],
    });
  });

  it.each(['clientId', 'serviceId', 'professionalId'] as const)(
    'recusa %s de B na criação e na edição, mesmo se for o único campo da alteração',
    async field => {
      const foreign = { [field]: other[field] };
      expect((await request('POST', path, { ...body, ...foreign })).status).toBe(404);
      expect((await request('PUT', path + '/' + own.id, foreign)).status).toBe(404);
      expect(writes).toHaveLength(0);
      expect(queued).not.toHaveBeenCalled();
      expect(db.appointment).toEqual([own, other]);
    }
  );

  it('bloqueia businessId divergente no corpo e na consulta mesmo com referências de A', async () => {
    expect((await request('POST', path, { ...body, businessId: B })).status).toBe(404);
    expect((await request('GET', path + '?businessId=' + B)).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect(queued).not.toHaveBeenCalled();
  });

  it('cria em A sem usar horários de B como conflito', async () => {
    db.appointment[1] = {
      ...other, professionalId: own.professionalId,
      startTime: new Date(body.startTime), endTime: new Date('2035-03-12T16:30:00Z'),
    };
    // O Prisma retorna as relações pedidas no include após a criação.
    const create = prisma.appointment.create.getMockImplementation();
    prisma.appointment.create.mockImplementationOnce(async (args: unknown) => ({
      ...await create(args), client: own.client, service: own.service,
      professional: own.professional, business: { id: A, name: 'Barbearia A' },
    }));
    const response = await request('POST', path, body);
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ ...body, businessId: A, startTime: new Date(body.startTime).toISOString() });
    // Os avisos saem pela fila do WhatsApp, não por aqui.
    expect(queued).not.toHaveBeenCalled();
  });

  it.each([
    ['GET', '', 'PENDING'], ['PUT', '', 'PENDING'], ['POST', '/confirm', 'CONFIRMED'],
    ['POST', '/cancel', 'CANCELLED'], ['POST', '/complete', 'COMPLETED'], ['POST', '/no-show', 'NO_SHOW'],
  ])('%s /:id%s só permite o agendamento de A', async (method, action, status) => {
    const call = (id: string) => request(method, path + '/' + id + action, method === 'PUT' ? body : undefined);
    expect((await call(other.id)).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect(queued).not.toHaveBeenCalled();
    const response = await call(own.id);
    expect(response.status).toBe(200);
    expect(response.body.data).toMatchObject({ id: own.id, businessId: A, status });
    if (method === 'PUT') expect(db.appointment[0].startTime).toEqual(new Date(body.startTime));
    expect(db.appointment[1]).toEqual(other);
    expect(db.client[1]).toEqual(other.client);
  });

  it('não conclui nem exibe agendamento de A ligado por erro a um cliente de B', async () => {
    db.appointment[0].clientId = other.clientId;
    db.appointment[0].client = other.client;
    expect((await request('GET', path + '/' + own.id)).status).toBe(404);
    expect((await request('POST', path + '/' + own.id + '/complete')).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect(queued).not.toHaveBeenCalled();
  });

  it('mostra somente a agenda de hoje de A', async () => {
    for (const appointment of db.appointment) appointment.startTime = new Date();
    const response = await request('GET', path + '/today');
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(own.id);
    expect(writes).toHaveLength(0);
  });

  it('atualiza as estatísticas somente com atendimentos de A', async () => {
    db.appointment[1] = { ...other, clientId: own.clientId, client: own.client, status: 'COMPLETED' };
    expect((await request('POST', path + '/' + own.id + '/complete')).status).toBe(200);
    expect(db.client[0]).toMatchObject({ totalAppointments: 1, totalSpent: '40' });
    expect(db.client[1]).toEqual(other.client);
    expect(prisma.client.update.mock.calls[0][0].where).toEqual({ id: own.clientId, businessId: A });
    expect(prisma.appointment.findMany.mock.calls[0][0].where.businessId).toBe(A);
  });

  it.each(['clientId', 'professionalId'] as const)('valida o filtro %s antes de listar', async field => {
    const call = (id: string) => request('GET', path + '?' + field + '=' + id);
    expect((await call(other[field])).status).toBe(404);
    expect(writes).toHaveLength(0);
    const response = await call(own[field]);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0].id).toBe(own.id);
  });

  it.each(['professionalId', 'serviceId'] as const)('valida %s ao consultar disponibilidade', async field => {
    const date = '2035-03-12';
    const dayOfWeek = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'][new Date(date).getDay()];
    seed({ workingHours: [{
      businessId: A, professionalId: own.professionalId, isActive: true, dayOfWeek,
      startTime: '09:00', endTime: '10:00',
    }] });
    const call = (id: string) => request('GET', path + '/availability?' + new URLSearchParams({
      professionalId: own.professionalId, serviceId: own.serviceId, date, [field]: id,
    }));
    expect((await call(other[field])).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect((await call(own[field])).body.data).toHaveLength(2);
    expect(prisma.appointment.findMany.mock.calls[0][0].where.businessId).toBe(A);
  });
});
