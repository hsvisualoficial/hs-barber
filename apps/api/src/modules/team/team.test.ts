import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, request, seed, writes } from '../../test/tenant';

const dono = { id: 'cprofessional001', businessId: A, name: 'Dono', phone: '11900000001', role: 'OWNER', isActive: true, passwordHash: 'x', commission: null };
const alheio = { id: 'cprofessional002', businessId: B, name: 'Outro', phone: '11900000002', role: 'PROFESSIONAL', isActive: true };

describe('Equipe', () => {
  beforeEach(() => {
    seed({
      user: [dono, alheio],
      service: [{ id: 'cservice001', businessId: A }, { id: 'cservice002', businessId: B }],
      serviceProfessional: [], userPhoto: [], workingHours: [],
    });
  });

  it('lista só a equipe do estabelecimento', async () => {
    const res = await request('GET', '/api/team');
    expect(res.status).toBe(200);
    expect(res.body.data.map((m: any) => m.name)).toEqual(['Dono']);
  });

  it('cadastra com serviço e foto', async () => {
    const res = await request('POST', '/api/team', {
      name: 'Rafael', phone: '(11) 90000-0011'.replace(/\D/g, ''), commission: 40,
      serviceIds: ['cservice001'], photo: 'data:image/jpeg;base64,AAAA',
    });
    expect(res.status).toBe(201);
    expect(db.user.at(-1)).toMatchObject({ businessId: A, role: 'PROFESSIONAL', commission: '40' });
    expect(db.userPhoto).toHaveLength(1);
    expect(db.serviceProfessional).toHaveLength(1);
  });

  it('recusa WhatsApp repetido e serviço de outro estabelecimento', async () => {
    expect((await request('POST', '/api/team', { name: 'X y', phone: '5511900000001' })).status).toBe(409);
    const res = await request('POST', '/api/team', { name: 'X y', phone: '11900000099', serviceIds: ['cservice002'] });
    expect(res.status).toBe(404);
    expect(writes).toHaveLength(0);
  });

  it('não altera gente de outro estabelecimento nem inativa o dono', async () => {
    expect((await request('PUT', '/api/team/' + alheio.id, { name: 'Invadido' })).status).toBe(404);
    expect((await request('PUT', '/api/team/' + dono.id, { isActive: false })).status).toBe(400);
    expect(writes).toHaveLength(0);
  });
});
