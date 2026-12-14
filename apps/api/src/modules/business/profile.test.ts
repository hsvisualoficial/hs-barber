import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, request, seed } from '../../test/tenant';
import { documentoValido } from '../../common/documento';

const business = (id: string, phone: string) => ({
  id, name: `Loja ${id}`, phone, type: 'BARBERSHOP', settings: { outro: 1 }, address: 'Rua Antiga, 1',
  city: null, state: null, zipCode: null,
});
const dono = { id: 'user-A', businessId: A, name: 'Helder', email: 'a@a.com', role: 'OWNER', isActive: true };

describe('Meu estabelecimento', () => {
  beforeEach(() => {
    seed({
      business: [business(A, '5511900000001'), business(B, '5511900000002')],
      user: [dono], businessLogo: [], workingHours: [],
    });
  });

  it('mostra o cadastro aproveitando o que já existia', async () => {
    const res = await request('GET', '/api/business/profile');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      nome: `Loja ${A}`, responsavel: 'Helder', rua: 'Rua Antiga, 1', segmento: 'BARBEARIA',
      email: 'a@a.com', logo: null, temHorarios: false,
    });
  });

  it('salva só no próprio estabelecimento, sem apagar outras configurações', async () => {
    const res = await request('PUT', '/api/business/profile', {
      whatsapp: '(11) 95555-4444', instagram: '@hs', documento: '11.222.333/0001-81', segmento: 'MANICURE',
      cep: '13219-500', rua: 'Av. Um', numero: '55', bairro: 'Centro', cidade: 'Jundiaí', uf: 'sp',
      logo: 'data:image/png;base64,AAAA',
    });
    expect(res.status).toBe(200);
    const mine = db.business.find((b) => b.id === A)!;
    expect(mine).toMatchObject({ phone: '5511955554444', type: 'SALON', zipCode: '13219500', state: 'SP', address: 'Av. Um, 55 - Centro' });
    expect(mine.settings).toMatchObject({ outro: 1, instagram: 'hs', documento: '11222333000181', segmento: 'MANICURE' });
    expect(db.business.find((b) => b.id === B)!.settings).toEqual({ outro: 1 });
    expect(res.body.data).toMatchObject({ segmento: 'MANICURE', instagram: 'hs' });
    expect(db.businessLogo).toHaveLength(1);
  });

  it('permite limpar um campo e remover a logo', async () => {
    db.businessLogo.push({ businessId: A, data: 'data:image/png;base64,AAAA' });
    await request('PUT', '/api/business/profile', { rua: '', logo: null });
    expect(db.business[0].address).toBeNull();
    expect(db.businessLogo).toHaveLength(0);
  });

  it('recusa documento e telefone errados', async () => {
    expect((await request('PUT', '/api/business/profile', { documento: '111.111.111-11' })).status).toBe(400);
    expect((await request('PUT', '/api/business/profile', { whatsapp: '123' })).status).toBe(400);
    expect(db.business[0].phone).toBe('5511900000001');
  });

  it('valida CPF, CNPJ e CNPJ com letras', () => {
    expect(documentoValido('52998224725')).toBe(true);
    expect(documentoValido('11222333000181')).toBe(true);
    expect(documentoValido('12ABC34501DE35')).toBe(true);
    expect(documentoValido('12ABC34501DE36')).toBe(false);
    expect(documentoValido('52998224724')).toBe(false);
  });
});
