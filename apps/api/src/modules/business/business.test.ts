import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, prisma, request, seed, writes } from '../../test/tenant';

const proA = { id: 'cprofessional001', businessId: A, isActive: true, name: 'Ana', role: 'ADMIN' };
const proB = { id: 'cprofessional002', businessId: B, isActive: true, name: 'Beto', role: 'ADMIN' };
const hour = { dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '18:00', isActive: true };

describe('Cadastro e equipe', () => {
  beforeEach(() => {
    seed({
      business: [{ id: A }, { id: B }],
      user: [proA, proB],
      workingHours: [proA, proB].map(p => ({ ...hour, businessId: p.businessId, professionalId: p.id })),
    });
  });

  it('só permite o detalhe do estabelecimento do token', async () => {
    expect((await request('GET', '/api/business/' + B)).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect((await request('GET', '/api/business/' + A)).body.data).toEqual({ id: A });
    expect((await request('GET', '/api/business')).body.data).toEqual({ id: A });
  });

  it('a rota de profissionais lista apenas profissionais de A', async () => {
    const result = await request('GET', '/api/business/professionals');
    expect(result.body.data).toEqual([proA]);
    const { select } = prisma.user.findMany.mock.calls[0][0];
    expect(select.services.where).toEqual({ service: { businessId: A } });
    expect(select.workingHours.where.businessId).toBe(A);
    expect(select.otpCode).toBeUndefined();
  });

  it.each([
    ['PUT', '', { name: 'Minha barbearia' }],
    ['POST', '/activate', { status: 'ACTIVE' }],
  ] as const)('%s /business%s altera apenas o negócio do token', async (method, route, change) => {
    const path = '/api/business' + route;
    expect((await request(method, path, { ...change, businessId: B })).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect((await request(method, path, method === 'PUT' ? change : {})).status).toBe(200);
    expect(db.business).toEqual([{ id: A, ...change }, { id: B }]);
  });

  it('adiciona o profissional apenas à equipe de A', async () => {
    const path = '/api/business/professionals';
    const professional = { name: 'Carlos', phone: '11912345678' };
    expect((await request('POST', path, { ...professional, businessId: B })).status).toBe(404);
    expect(writes).toHaveLength(0);
    const response = await request('POST', path, professional);
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ ...professional, businessId: A });
    expect(db.user[1]).toEqual(proB);
  });

  it.each(['PUT', 'DELETE'])('%s só permite modificar profissional de A', async method => {
    const body = { name: 'Alterado' };
    const path = '/api/business/professionals/';
    expect((await request(method, path + proB.id, body)).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect((await request(method, path + proA.id, body)).status).toBe(200);
    expect(db.user[0]).toMatchObject(method === 'PUT' ? { name: body.name } : { isActive: false });
    expect(writes[0].args.where).toEqual({ id: proA.id, businessId: A });
    expect(db.user[1]).toEqual(proB);
  });

  it.each(['GET', 'PUT'])('%s valida de quem são os horários do profissional', async method => {
    const call = (professionalId: string) => method === 'GET'
      ? request(method, '/api/business/hours?professionalId=' + professionalId)
      : request(method, '/api/business/hours', { professionalId, hours: [hour] });
    expect((await call(proB.id)).status).toBe(404);
    expect(writes).toHaveLength(0);
    const response = await call(proA.id);
    expect(response.status).toBe(200);
    expect(response.body.data).toHaveLength(1);
    expect(response.body.data[0]).toMatchObject({ businessId: A, professionalId: proA.id });
    expect(db.workingHours).toContainEqual({ ...hour, businessId: B, professionalId: proB.id });
  });
});
