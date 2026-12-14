import { beforeEach, describe, expect, it, vi } from 'vitest';
import { A, B, db, prisma, request, seed, writes } from '../../test/tenant';

const own = { id: 'cclient001', businessId: A, name: 'Ana', phone: '11987654320' };
const other = { id: 'cclient002', businessId: B, name: 'Beto', phone: '11987654321' };
const professionalA = 'cprofessional001';
const professionalB = 'cprofessional002';

describe('Clientes', () => {
  beforeEach(() => {
    seed({
      client: [own, other],
      user: [{ id: professionalA, businessId: A }, { id: professionalB, businessId: B }],
      appointment: [own, other].map(c => ({ businessId: c.businessId, clientId: c.id })),
      message: [own, other].map(c => ({ businessId: c.businessId, clientId: c.id })),
    });
  });

  it.each(['GET', 'PUT', 'DELETE'])('%s bloqueia o cliente de B sem alterar o histórico', async method => {
    const body = method === 'PUT' ? { name: 'Alterado' } : undefined;
    const response = await request(method, '/api/clients/' + other.id, body);
    expect(response.status).toBe(404);
    expect(writes).toHaveLength(0);
    expect(db.client).toEqual([own, other]);
    expect(db.appointment).toHaveLength(2);
    expect(db.message).toHaveLength(2);
  });

  it('lista somente A e restringe o histórico relacionado, inclusive no detalhe', async () => {
    expect((await request('GET', '/api/clients')).body.data).toEqual([own]);
    expect((await request('GET', '/api/clients/' + own.id)).body.data).toEqual(own);
    expect(prisma.client.findMany.mock.calls[0][0].include.appointments.where).toMatchObject({
      businessId: A, professional: { businessId: A }, service: { businessId: A },
    });
    expect(prisma.client.findUnique.mock.calls[0][0].include).toMatchObject({
      messages: { where: { businessId: A } },
      appointments: { where: { businessId: A } },
    });
  });

  it('não devolve mensagens, serviços ou profissionais de B em um histórico misturado', async () => {
    const linked = { businessId: A, client: own, service: { businessId: A }, professional: { businessId: A } };
    db.client[0].messages = [{ businessId: A }, { businessId: B }];
    db.client[0].appointments = [
      linked, { ...linked, businessId: B }, { ...linked, service: { businessId: B } },
      { ...linked, professional: { businessId: B } },
    ];
    const response = await request('GET', '/api/clients/' + own.id);
    expect(response.status).toBe(200);
    expect(response.body.data.messages).toEqual([{ businessId: A }]);
    expect(response.body.data.appointments).toEqual([linked]);
    expect(writes).toHaveLength(0);
  });

  it('limita as listas de aniversariantes e inativos ao estabelecimento do token', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date(2030, 0, 7));
      for (const client of db.client) {
        client.birthDate = new Date(1990, 0, 8);
        client.lastVisitAt = new Date(2029, 0, 8);
        client.totalAppointments = 1;
      }
      for (const route of ['birthdays', 'inactive']) {
        const response = await request('GET', '/api/clients/' + route);
        expect(response.status).toBe(200);
        expect(response.body.data.map((c: { id: string }) => c.id)).toEqual([own.id]);
      }
    } finally {
      vi.useRealTimers();
    }
  });

  it.each(['POST', 'PUT'])('%s valida o profissional preferido antes de escrever', async method => {
    const path = method === 'POST' ? '/api/clients' : '/api/clients/' + own.id;
    const body = { name: 'Cliente novo', phone: '11987654323' };
    expect((await request(method, path, { ...body, preferredProfessionalId: professionalB })).status).toBe(404);
    expect(writes).toHaveLength(0);
    const response = await request(method, path, { ...body, preferredProfessionalId: professionalA });
    expect(response.status).toBe(method === 'POST' ? 201 : 200);
    expect(response.body.data).toMatchObject({ preferredProfessionalId: professionalA, businessId: A });
    expect(db.client[1]).toEqual(other);
  });

  it('atualiza o nome gerado pelo sistema só para o cliente do próprio negócio', async () => {
    db.client[0].name = 'Novo Cliente';
    db.client[1].phone = own.phone;
    const result = await request('POST', '/api/clients', { phone: own.phone, name: 'Nome real' });
    expect(result.status).toBe(201);
    expect(writes[0].args.where).toEqual({ id: own.id, businessId: A });
    expect(db.client[0].name).toBe('Nome real');
    expect(db.client[1].name).toBe(other.name);
  });

  it('exclui somente o cliente, as mensagens e os agendamentos de A', async () => {
    expect((await request('DELETE', '/api/clients/' + own.id)).status).toBe(200);
    expect(db.client).toEqual([other]);
    expect(db.appointment).toEqual([{ businessId: B, clientId: other.id }]);
    expect(db.message).toEqual([{ businessId: B, clientId: other.id }]);
    for (const write of writes) expect(write.args.where.businessId).toBe(A);
  });

  it.each(['appointments', 'messages', 'payments'])(
    'evita o efeito em cascata quando um vínculo antigo de %s pertence a B',
    async field => {
      db.client[0][field] = [{ businessId: B, clientId: own.id }];
      expect((await request('DELETE', '/api/clients/' + own.id)).status).toBe(404);
      expect(writes).toHaveLength(0);
    }
  );
});

describe('Clientes: foto, busca e WhatsApp repetido', () => {
  beforeEach(() => seed({ client: [{ ...own }, { ...other }] }));

  it('recusa WhatsApp já cadastrado, com ou sem o 55', async () => {
    const response = await request('POST', '/api/clients', { name: 'Outra', phone: '55' + own.phone });
    expect(response.status).toBe(409);
    expect(writes).toHaveLength(0);
  });

  it('não grava foto em cliente de outro negócio nem aceita outro formato', async () => {
    const photo = 'data:image/jpeg;base64,AAAA';
    expect((await request('PUT', '/api/clients/' + other.id, { photo })).status).toBe(404);
    expect((await request('PUT', '/api/clients/' + own.id, { photo: 'data:image/svg+xml;base64,AAAA' })).status).toBe(400);
    expect(writes).toHaveLength(0);
  });

  it('guarda CPF, Instagram, endereço e bloqueio; liberar apaga o motivo', async () => {
    const url = '/api/clients/' + own.id;
    const address = { cep: '13219-500', rua: 'Av. Um', numero: '55', cidade: 'Jundiaí', uf: 'SP' };
    expect((await request('PUT', url, { cpf: '529.982.247-25', instagram: '@ana', address, blocked: true, blockReason: 'Faltas' })).status).toBe(200);
    expect(db.client[0]).toMatchObject({ cpf: '52998224725', instagram: '@ana', address, blocked: true, blockReason: 'Faltas' });
    expect((await request('PUT', url, { blocked: false, cpf: '' })).status).toBe(200);
    expect(db.client[0]).toMatchObject({ blocked: false, blockReason: null, cpf: null });
    expect((await request('PUT', url, { cpf: '11111111111' })).status).toBe(400);
  });
});
