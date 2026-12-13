import { describe, it, expect, beforeEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { request, seed, A, B, env, redis, writes, prisma, db } from '../../test/tenant';
import { hashPassword } from '../../common/utils/password';

describe('Manager Routes', () => {
  const managerId = 'manager-1';
  const managerToken = jwt.sign(
    { userId: managerId, businessId: 'manager', role: 'MANAGER', managerId },
    env.JWT_SECRET
  );

  const userToken = jwt.sign(
    { userId: 'user-A', businessId: A, role: 'OWNER' },
    env.JWT_SECRET
  );

  // Valid CUID format: starts with 'c' followed by timestamp and random chars
  const validBusinessId = 'clxxxxxxxxxxxxxxxxxxxxxxx';
  const validBusinessId2 = 'clxxxxxxxxxxxxxxxxxxxxxyy';
  const validUserId = 'clxxxxxxxxxxxxxxxxxxxxxxz';
  const validUserId2 = 'clxxxxxxxxxxxxxxxxxxxxxxw';

  beforeEach(async () => {
    for (const key of Object.keys(db)) delete db[key];
    writes.length = 0;
    vi.clearAllMocks();

    // Seed manager for auth tests
    const { hash, salt } = await hashPassword('ManagerPass123');
    seed({
      manager: [{
        id: managerId,
        email: 'manager@test.com',
        passwordHash: hash,
        passwordSalt: salt,
        isActive: true,
        passwordChangedAt: new Date(Date.now() - 86_400_000),
        createdAt: new Date(),
        updatedAt: new Date(),
      }],
    });
  });

  describe('Authentication', () => {
    it('should reject requests without token', async () => {
      const res = await request('GET', '/api/manager/businesses', undefined, {});
      expect(res.status).toBe(401);
    });

    it('should reject establishment user token', async () => {
      const res = await request('GET', '/api/manager/businesses', undefined, {
        authorization: `Bearer ${userToken}`,
      });
      expect(res.status).toBe(401);
    });

    it('should accept manager token', async () => {
      seed({ business: [] });

      const res = await request('GET', '/api/manager/businesses', undefined, {
        authorization: `Bearer ${managerToken}`,
      });
      expect(res.status).toBe(200);
    });
  });

  describe('GET /api/manager/businesses', () => {
    it('should list businesses with pagination', async () => {
      seed({
        business: [
          { id: validBusinessId, name: 'Biz 1', slug: 'biz-1', phone: '5511999999999', type: 'SALON', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), users: [] },
          { id: validBusinessId2, name: 'Biz 2', slug: 'biz-2', phone: '5511888888888', type: 'BARBERSHOP', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), users: [] },
        ],
      });

      const res = await request('GET', '/api/manager/businesses', undefined, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.data).toHaveLength(2);
      expect(res.body.data.pagination).toMatchObject({
        page: 1,
        limit: 20,
        total: 2,
        totalPages: 1,
      });
    });

    it('should filter by status', async () => {
      seed({
        business: [
          { id: validBusinessId, name: 'Biz 1', slug: 'biz-1', phone: '5511999999999', type: 'SALON', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), users: [] },
          { id: validBusinessId2, name: 'Biz 2', slug: 'biz-2', phone: '5511888888888', type: 'BARBERSHOP', status: 'BLOCKED', createdAt: new Date(), updatedAt: new Date(), users: [] },
        ],
      });

      const res = await request('GET', '/api/manager/businesses?status=BLOCKED', undefined, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.data).toHaveLength(1);
      expect(res.body.data.data[0].status).toBe('BLOCKED');
    });
  });

  describe('GET /api/manager/businesses/:businessId', () => {
    it('should return business details with users', async () => {
      seed({
        business: [
          { id: validBusinessId, name: 'Biz 1', slug: 'biz-1', phone: '5511999999999', type: 'SALON', status: 'ACTIVE', createdAt: new Date(), updatedAt: new Date(), users: [
            { id: validUserId, businessId: validBusinessId, name: 'Owner', phone: '5511999999999', email: 'owner@test.com', role: 'OWNER', isActive: true, createdAt: new Date() },
          ] },
        ],
      });

      const res = await request('GET', `/api/manager/businesses/${validBusinessId}`, undefined, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(validBusinessId);
      expect(res.body.data.users).toHaveLength(1);
    });

    it('should return 404 for non-existent business', async () => {
      const res = await request('GET', '/api/manager/businesses/clxxxxxxxxxxxxxxxxxxxxxxx0', undefined, {
        authorization: `Bearer ${managerToken}`,
      });
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/manager/businesses', () => {
    it('should create business with owner and return provisional password', async () => {
      const input = {
        name: 'New Business',
        slug: 'new-business',
        phone: '5511777777777',
        email: 'new@test.com',
        type: 'SALON',
        ownerName: 'John Owner',
        ownerPhone: '5511666666666',
        ownerEmail: 'owner@test.com',
      };

      const res = await request('POST', '/api/manager/businesses', input, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(201);
      expect(res.body.data.business).toMatchObject({ name: input.name, slug: input.slug });
      expect(res.body.data.ownerProvisionalPassword).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(writes.some(w => w.model === 'business' && w.method === 'create')).toBe(true);
      expect(writes.some(w => w.model === 'user' && w.method === 'create')).toBe(true);
    });

    it('should reject duplicate slug', async () => {
      seed({ business: [{ id: 'existing', slug: 'existing-slug', phone: '5511999999999' }] });

      const res = await request('POST', '/api/manager/businesses', {
        name: 'New',
        slug: 'existing-slug',
        phone: '5511777777777',
        ownerName: 'Owner',
        ownerPhone: '5511666666666',
        ownerEmail: 'owner@example.com',
      }, { authorization: `Bearer ${managerToken}` });

      expect(res.status).toBe(409);
    });

    it('should reject duplicate phone', async () => {
      seed({ business: [{ id: 'existing', slug: 'other-slug', phone: '5511999999999' }] });

      const res = await request('POST', '/api/manager/businesses', {
        name: 'New',
        slug: 'new-slug',
        phone: '5511999999999',
        ownerName: 'Owner',
        ownerPhone: '5511666666666',
        ownerEmail: 'owner@example.com',
      }, { authorization: `Bearer ${managerToken}` });

      expect(res.status).toBe(409);
    });
  });

  describe('e-mail de acesso', () => {
    it('recusa e-mail que já entra em outro cadastro, mesmo com maiúsculas', async () => {
      seed({ business: [], user: [{ id: 'outro', businessId: A, email: 'dono@example.com', passwordHash: 'x' }] });
      const res = await request('POST', '/api/manager/businesses', {
        name: 'Nova', slug: 'nova', phone: '5511777777777',
        ownerName: 'Dono', ownerPhone: '5511666666666', ownerEmail: 'DONO@example.com',
      }, { authorization: `Bearer ${managerToken}` });
      expect(res.status).toBe(409);
      expect(writes.some(w => w.model === 'business')).toBe(false);
    });
  });

  describe('POST /api/manager/businesses/:businessId/users/:userId/provisional-password', () => {
    it('should generate provisional password for user', async () => {
      seed({
        business: [{ id: validBusinessId, name: 'Biz', slug: 'biz-1', phone: '5511999999999', users: [
          { id: validUserId, businessId: validBusinessId, name: 'User', phone: '5511888888888' },
        ] }],
        user: [{ id: validUserId, businessId: validBusinessId, name: 'User', phone: '5511888888888', email: 'user@example.com' }],
      });

      const res = await request('POST', `/api/manager/businesses/${validBusinessId}/users/${validUserId}/provisional-password`, {}, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.provisionalPassword).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
      expect(writes.some(w => w.model === 'user' && w.method === 'update' && w.args.data.passwordProvisional === true)).toBe(true);
    });

    it('should return 404 for non-existent user', async () => {
      const res = await request('POST', `/api/manager/businesses/${validBusinessId}/users/clxxxxxxxxxxxxxxxxxxxxxxx0/provisional-password`, {}, {
        authorization: `Bearer ${managerToken}`,
      });
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/manager/businesses/:businessId/block', () => {
    it('should block business and revoke sessions', async () => {
      seed({
        business: [{ id: validBusinessId, name: 'Biz', slug: 'biz-1', phone: '5511999999999', status: 'ACTIVE', users: [
          { id: validUserId, businessId: validBusinessId },
          { id: validUserId2, businessId: validBusinessId },
        ] }],
        user: [
          { id: validUserId, businessId: validBusinessId },
          { id: validUserId2, businessId: validBusinessId },
        ],
      });

      const res = await request('POST', `/api/manager/businesses/${validBusinessId}/block`, {}, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(writes.some(w => w.model === 'business' && w.method === 'update' && w.args.data.status === 'BLOCKED')).toBe(true);
      expect(redis.del).toHaveBeenCalledTimes(2);
    });

    it('should reject if already blocked', async () => {
      seed({ business: [{ id: validBusinessId, status: 'BLOCKED', users: [] }] });

      const res = await request('POST', `/api/manager/businesses/${validBusinessId}/block`, {}, {
        authorization: `Bearer ${managerToken}`,
      });
      expect(res.status).toBe(400);
    });
  });

  describe('POST /api/manager/businesses/:businessId/unblock', () => {
    it('should unblock business', async () => {
      seed({ business: [{ id: validBusinessId, status: 'BLOCKED', users: [] }] });

      const res = await request('POST', `/api/manager/businesses/${validBusinessId}/unblock`, {}, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(writes.some(w => w.model === 'business' && w.method === 'update' && w.args.data.status === 'ACTIVE')).toBe(true);
    });

    it('should reject if not blocked', async () => {
      seed({ business: [{ id: validBusinessId, status: 'ACTIVE', users: [] }] });

      const res = await request('POST', `/api/manager/businesses/${validBusinessId}/unblock`, {}, {
        authorization: `Bearer ${managerToken}`,
      });
      expect(res.status).toBe(400);
    });
  });

  describe('Establishment user trying to access manager routes', () => {
    const testRoutes = [
      { method: 'GET', path: '/api/manager/businesses' },
      { method: 'GET', path: `/api/manager/businesses/${validBusinessId}` },
      { method: 'POST', path: '/api/manager/businesses', body: {} },
      { method: 'POST', path: `/api/manager/businesses/${validBusinessId}/users/${validUserId}/provisional-password`, body: {} },
      { method: 'POST', path: `/api/manager/businesses/${validBusinessId}/block`, body: {} },
      { method: 'POST', path: `/api/manager/businesses/${validBusinessId}/unblock`, body: {} },
    ];

    it.each(testRoutes)('should reject $method $path for establishment user', async ({ method, path, body }) => {
      const res = await request(method, path, body, {
        authorization: `Bearer ${userToken}`,
      });
      expect(res.status).toBe(401);
    });
  });
});