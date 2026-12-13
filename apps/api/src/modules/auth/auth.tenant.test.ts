import { describe, it, expect } from 'vitest';
import jwt from 'jsonwebtoken';
import { A, B, env, request, seed, redis, writes, prisma } from '../../test/tenant';

const user = { id: 'user-A', businessId: A, role: 'OWNER', isActive: true, business: { id: A } };

describe('Identidade do estabelecimento', () => {
  it.each([undefined, '', '  ', { not: B }])('rejeita token sem estabelecimento válido (%j)', async businessId => {
    const token = jwt.sign({ businessId, userId: user.id, role: user.role }, env.JWT_SECRET);
    const res = await request('GET', '/api/auth/me', undefined, { authorization: 'Bearer ' + token });
    expect(res.status).toBe(401);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(writes).toHaveLength(0);
  });

  it.each([A, B])('confere o vínculo do usuário no perfil (%s)', async businessId => {
    seed({ user: [{ ...user, businessId }] });
    const res = await request('GET', '/api/auth/me');
    expect(res.status).toBe(businessId === A ? 200 : 404);
    if (businessId === A) expect(res.body.data.business.id).toBe(A);
    expect(writes).toHaveLength(0);
  });

  it.each([A, B])('renova somente a sessão da mesma barbearia (%s)', async businessId => {
    seed({ user: [{ ...user, businessId }] });
    const refreshToken = jwt.sign({ userId: user.id, businessId: A }, env.JWT_REFRESH_SECRET);
    redis.get.mockResolvedValueOnce(refreshToken);
    const res = await request('POST', '/api/auth/refresh', { refreshToken });
    expect(res.status).toBe(businessId === A ? 200 : 401);
    expect(redis.setex).toHaveBeenCalledTimes(businessId === A ? 1 : 0);
    expect(writes).toHaveLength(0);
  });

  it('vincula o código e a resposta à mesma conta mesmo com telefone repetido', async () => {
    const phone = '5599999999999';
    seed({ user: [{ ...user, phone }, { ...user, phone, id: 'user-B', businessId: B, business: { id: B } }] });
    expect((await request('POST', '/api/auth/otp/request', { phone })).status).toBe(200);
    const code = redis.setex.mock.calls.find(call => call[0] === 'otp:user:user-A')?.[2];
    expect(code).toHaveLength(6);
    const res = await request('POST', '/api/auth/otp/verify', { phone, otp: code });
    expect(res.status).toBe(200);
    expect(res.body.data.business.id).toBe(A);
    expect(prisma.user.findFirst).toHaveBeenCalledTimes(2);
    expect(writes.map(w => w.args.where)).toEqual(Array(2).fill({ id: user.id, businessId: A }));
  });

  it('não aceita código de outra conta que compartilha o telefone', async () => {
    const phone = '5599999999999';
    seed({ user: [{ ...user, phone }, { ...user, phone, id: 'user-B', businessId: B }] });
    redis.get.mockImplementationOnce(async key => key === 'otp:user:user-A' ? null : '000000');
    expect((await request('POST', '/api/auth/otp/verify', { phone, otp: '000000' })).status).toBe(401);
    expect(writes).toHaveLength(0);
  });

  it('encerra a sessão do token, ignorando identificadores enviados no corpo', async () => {
    expect((await request('POST', '/api/auth/logout', { userId: 'user-B' })).status).toBe(200);
    expect(redis.del).toHaveBeenCalledWith('refresh:user-A');
  });
});
