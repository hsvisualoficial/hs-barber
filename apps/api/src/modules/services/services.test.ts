import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, prisma, request, seed, writes } from '../../test/tenant';

const proA = { id: 'cprofessional001', businessId: A };
const proB = { id: 'cprofessional002', businessId: B };
const own = {
  id: 'cservice001', name: 'Corte', businessId: A, isActive: true,
  professionals: [{ professionalId: proA.id, professional: proA, customDuration: 30 }],
};
const other = {
  id: 'cservice002', name: 'Escova', businessId: B, isActive: true,
  professionals: [{ professionalId: proB.id, professional: proB }],
};

describe('Serviços', () => {
  beforeEach(() => {
    seed({
      user: [proA, proB], service: [own, other],
      serviceProfessional: [
        { serviceId: own.id, professional: proA, service: own },
        { serviceId: other.id, professional: proB, service: other },
      ],
    });
  });

  it.each(['GET', 'PUT', 'DELETE'])('%s permite somente o serviço de A', async method => {
    const body = method === 'PUT' ? { name: 'Barba', professionalIds: [proA.id] } : undefined;
    expect((await request(method, '/api/services/' + other.id, body)).status).toBe(404);
    expect(writes).toHaveLength(0);
    const response = await request(method, '/api/services/' + own.id, body);
    expect(response.status).toBe(200);
    if (method === 'GET') expect(response.body.data).toEqual(own);
    if (method === 'PUT') expect(db.service[0].name).toBe('Barba');
    if (method === 'DELETE') expect(db.service[0].isActive).toBe(false);
    expect(db.service[1]).toEqual(other);
  });

  it.each(['POST', 'PUT'])('%s valida toda a equipe antes de trocar qualquer vínculo', async method => {
    const path = method === 'POST' ? '/api/services' : '/api/services/' + own.id;
    const body = { name: 'Barba', duration: 30, price: 35 };
    expect((await request(method, path, { ...body, professionalIds: [proA.id, proB.id] })).status).toBe(404);
    expect(writes).toHaveLength(0);
    expect(db.serviceProfessional).toHaveLength(2);
    const response = await request(method, path, { ...body, professionalIds: [proA.id] });
    expect(response.status).toBe(method === 'POST' ? 201 : 200);
    expect(response.body.data.businessId).toBe(A);
    if (method === 'PUT') {
      expect(writes[0].args.where).toMatchObject({
        serviceId: own.id, service: { businessId: A }, professional: { businessId: A },
      });
      expect(db.serviceProfessional[0].serviceId).toBe(other.id);
    }
  });

  it('limita as listagens por estabelecimento e valida o profissional informado', async () => {
    const path = '/api/services/professional/';
    expect((await request('GET', path + proB.id)).status).toBe(404);
    expect(writes).toHaveLength(0);
    // Vínculo inconsistente antigo não pode trazer o serviço de B.
    db.service[1].professionals.push({ professionalId: proA.id });
    db.service[0].professionals.push({ professionalId: proB.id, professional: proB });
    expect((await request('GET', path + proA.id)).body.data).toEqual([{ ...own, duration: 30 }]);
    expect((await request('GET', '/api/services')).body.data).toEqual([own]);
    expect(prisma.service.findMany.mock.calls[1][0].include.professionals.where)
      .toEqual({ professional: { businessId: A } });
  });

  it('guarda e remove a foto só do próprio serviço', async () => {
    const photo = 'data:image/jpeg;base64,aGVsbG8=';
    expect((await request('PUT', '/api/services/' + other.id, { photo })).status).toBe(404);
    expect((await request('PUT', '/api/services/' + own.id, { photo })).status).toBe(200);
    expect(prisma.servicePhoto.upsert.mock.calls[0][0].where).toEqual({ serviceId: own.id });
    expect((await request('PUT', '/api/services/' + own.id, { photo: null })).status).toBe(200);
    expect(prisma.servicePhoto.deleteMany).toHaveBeenCalledWith({ where: { serviceId: own.id } });
    expect((await request('PUT', '/api/services/' + own.id, { photo: 'data:text/html,x' })).status).toBe(400);
  });
});
