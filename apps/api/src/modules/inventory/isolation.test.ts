import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, prisma, request, seed, writes } from '../../test/tenant';

const base = '/api/inventory';
const movement = { type: 'PURCHASE', quantity: 2, appointmentId: 'agenda-A' };

beforeEach(() => {
  const product = { id: 'item-A', businessId: A, costPrice: 3, currentStock: 1, minStock: 2, isActive: true };
  const service = { id: 'servico-A', businessId: A };
  const stock = { businessId: A, product, productId: product.id, createdAt: new Date(), type: 'PURCHASE', totalCost: 3 };
  seed({
    product: [product, { ...product, id: 'item-B', businessId: B }],
    service: [service, { id: 'servico-B', businessId: B }],
    appointment: [
      { id: 'agenda-A', businessId: A, service, professional: { businessId: A }, client: { businessId: A } },
      { id: 'agenda-B', businessId: B, service: { businessId: B }, professional: { businessId: B }, client: { businessId: B } },
    ],
    serviceProduct: [
      { id: 'vinculo-A', service, product, serviceId: service.id, productId: product.id, quantityUsed: 1 },
      { id: 'vinculo-B', serviceId: 'servico-B', productId: 'item-B', quantityUsed: 3 },
    ],
    stockMovement: [
      { ...stock, id: 'estoque-A' },
      { ...stock, id: 'estoque-B', businessId: B },
      { ...stock, id: 'vinculo-invalido', productId: 'item-B', product: { businessId: B } },
      { ...stock, id: 'usuario-invalido', userId: 'user-B', user: { businessId: B } },
    ],
  });
});

describe('Estoque da barbearia A', () => {
  it.each<[string, string, unknown?]>([
    ['GET', '/products/item-B'],
    ['PUT', '/products/item-B', { name: 'Outro nome' }],
    ['PUT', '/products/item-A', { name: 'Outro nome', businessId: B }],
    ['GET', '/products?businessId=' + B],
    ['POST', '/products', { name: 'Gel', businessId: B }],
    ['POST', '/products/item-B/movement', movement],
    ['POST', '/products/item-A/movement', { ...movement, appointmentId: 'agenda-B' }],
    ['POST', '/products/item-A/services/servico-B', { quantityUsed: 2 }],
    ['POST', '/products/item-B/services/servico-A', { quantityUsed: 2 }],
    ['DELETE', '/products/item-A/services/servico-B'],
    ['DELETE', '/products/item-B/services/servico-A'],
    ['DELETE', '/products/item-B/services/servico-B'],
    ['GET', '/movements?productId=item-B'],
  ])('recusa %s %s sem gravar', async (method, path, body) => {
    const response = await request(method, base + path, body);
    expect(response.status).toBe(404);
    expect(writes).toHaveLength(0);
  });

  it('busca o produto de A e limita movimentações e serviços incluídos', async () => {
    const response = await request('GET', base + '/products/item-A');
    expect(response.status).toBe(200);
    expect(response.body.id).toBe('item-A');
    expect(prisma.product.findUnique.mock.calls[0][0].include).toMatchObject({
      movements: { where: { businessId: A } },
      serviceProducts: { where: { service: { businessId: A } } },
    });
  });

  it('lista produtos e alertas de A', async () => {
    const products = await request('GET', base + '/products');
    const alerts = await request('GET', base + '/alerts/low-stock');
    expect(products.status).toBe(200);
    expect(alerts.status).toBe(200);
    expect(products.body).toMatchObject([{ id: 'item-A' }]);
    expect(alerts.body.lowStock).toMatchObject([{ id: 'item-A' }]);
  });

  it('cria produto e registra estoque inicial em A', async () => {
    const response = await request('POST', base + '/products', {
      name: 'Cera', costPrice: 2, initialStock: 3,
    });
    expect(response.status).toBe(200);
    expect(response.body.businessId).toBe(A);
    expect(db.stockMovement.at(-1)).toMatchObject({ businessId: A, productId: response.body.id });
  });

  it('atualiza apenas o produto de A', async () => {
    const response = await request('PUT', base + '/products/item-A', { name: 'Gel' });
    expect(response.status).toBe(200);
    expect(db.product[0]).toMatchObject({ name: 'Gel', businessId: A });
    expect(db.product[1].name).toBeUndefined();
  });

  it('movimenta produto com agendamento de A', async () => {
    const response = await request('POST', base + '/products/item-A/movement', movement);
    expect(response.status).toBe(200);
    expect(response.body.movement).toMatchObject({ businessId: A, userId: 'user-A', appointmentId: 'agenda-A' });
    expect(db.product[0].currentStock).toBe(3);
    expect(db.product[1].currentStock).toBe(1);
  });

  it('atualiza e remove somente o vínculo entre produto e serviço de A', async () => {
    const path = base + '/products/item-A/services/servico-A';
    expect((await request('POST', path, { quantityUsed: 2 })).status).toBe(200);
    expect(db.serviceProduct[0].quantityUsed).toBe(2);
    expect((await request('DELETE', path)).status).toBe(200);
    expect(db.serviceProduct).toMatchObject([{ id: 'vinculo-B', quantityUsed: 3 }]);
  });

  it('filtra histórico e estatísticas, inclusive vínculos antigos incorretos', async () => {
    const history = await request('GET', base + '/movements?productId=item-A');
    const stats = await request('GET', base + '/stats');
    expect(history.status).toBe(200);
    expect(history.body).toMatchObject([{ id: 'estoque-A' }]);
    expect(stats.status).toBe(200);
    expect(stats.body).toMatchObject({ totalProducts: 1, monthlyPurchases: 3 });
  });
});
