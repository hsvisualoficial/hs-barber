import { expect, it } from 'vitest';
import { request, writes } from './test/tenant';

it('as rotas públicas de identificação e saúde não consultam dados das barbearias', async () => {
  for (const path of ['/api', '/api/health']) {
    const res = await request('GET', path, undefined, { authorization: '' });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.businessId).toBeUndefined();
  }
  expect(writes).toHaveLength(0);
});

it('o cadastro público declarado separadamente não está montado no servidor', async () => {
  const res = await request('POST', '/api/business/onboarding', {});
  expect(res.status).toBe(404);
  expect(res.body.error.message).toBe('Rota não encontrada');
  expect(writes).toHaveLength(0);
});
