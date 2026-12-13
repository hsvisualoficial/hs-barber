import { describe, it, expect, beforeEach, vi } from 'vitest';
import jwt from 'jsonwebtoken';
import { request, seed, A, env, redis, writes, prisma } from '../../test/tenant';
import { hashPassword, generateProvisionalPassword } from '../../common/utils/password';

describe('Auth Routes - Email/Password', () => {
  const businessId = A;
  const userId = 'user-A';
  const phone = '55999999999';
  const email = 'test@example.com';
  const password = 'SecurePass123';

  beforeEach(async () => {
    vi.clearAllMocks();
    const { hash, salt } = await hashPassword(password);
    seed({
      user: [{
        id: userId,
        businessId,
        name: 'Test User',
        phone,
        email: email.toLowerCase(),
        role: 'OWNER',
        isActive: true,
        passwordHash: hash,
        passwordSalt: salt,
        passwordProvisional: false,
        passwordChangedAt: new Date(Date.now() - 86_400_000),
        failedLoginAttempts: 0,
        lockedUntil: null,
        business: { id: businessId, name: 'Test Business', slug: 'test-biz', type: 'SALON', status: 'ACTIVE', whatsappConnected: false },
      }],
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login with email and password', async () => {
      const res = await request('POST', '/api/auth/login', { email, password });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('accessToken');
      expect(res.body.data).toHaveProperty('refreshToken');
      expect(res.body.data.user).toMatchObject({
        id: userId,
        name: 'Test User',
        email: email.toLowerCase(),
        role: 'OWNER',
        isProvisional: false,
      });
    });

    it('should normalize email to lowercase', async () => {
      const res = await request('POST', '/api/auth/login', { email: 'TEST@EXAMPLE.COM', password });

      expect(res.status).toBe(200);
      expect(prisma.user.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ email: { equals: 'test@example.com', mode: 'insensitive' } }),
        })
      );
    });

    it('should reject wrong password', async () => {
      const res = await request('POST', '/api/auth/login', { email, password: 'wrong-password' });
      expect(res.status).toBe(401);
    });

    it('should reject non-existent email', async () => {
      const res = await request('POST', '/api/auth/login', { email: 'nonexistent@example.com', password });
      expect(res.status).toBe(401);
    });

    it('should reject user without password set', async () => {
      seed({
        user: [{
          id: 'user-no-pass',
          businessId,
          name: 'No Pass',
          phone: '55888888888',
          email: 'nopass@example.com',
          role: 'PROFESSIONAL',
          isActive: true,
          passwordHash: null,
          passwordSalt: null,
        }],
      });

      const res = await request('POST', '/api/auth/login', { email: 'nopass@example.com', password });
      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/auth/change-password', () => {
    const userToken = jwt.sign({ userId, businessId, role: 'OWNER' }, env.JWT_SECRET);

    it('should change password with correct current password', async () => {
      const newPassword = 'NewSecurePass456';

      const res = await request('POST', '/api/auth/change-password', { currentPassword: password, newPassword }, {
        authorization: `Bearer ${userToken}`,
      });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Senha alterada com sucesso. Faça login novamente.');
      expect(writes.some(w => w.model === 'user' && w.method === 'update' && w.args.data.passwordProvisional === false)).toBe(true);
      expect(redis.del).toHaveBeenCalledWith(`refresh:${userId}`);
    });

    it('should reject wrong current password', async () => {
      const res = await request('POST', '/api/auth/change-password', { currentPassword: 'wrong', newPassword: 'NewPass123' }, {
        authorization: `Bearer ${userToken}`,
      });
      expect(res.status).toBe(401);
    });

    it('should reject weak new password', async () => {
      const res = await request('POST', '/api/auth/change-password', { currentPassword: password, newPassword: '123' }, {
        authorization: `Bearer ${userToken}`,
      });
      expect(res.status).toBe(400);
    });

    it('should require authentication', async () => {
      const res = await request('POST', '/api/auth/change-password', { currentPassword: password, newPassword: 'NewPass123' }, { authorization: '' });
      expect(res.status).toBe(401);
    });
  });

  describe('Provisional password flow', () => {
    const userToken = jwt.sign({ userId, businessId, role: 'OWNER' }, env.JWT_SECRET);

    it('should allow login with provisional password', async () => {
      const provisionalPassword = generateProvisionalPassword();
      const { hash, salt } = await hashPassword(provisionalPassword);

      seed({
        user: [{
          id: 'user-prov',
          businessId,
          name: 'Provisional User',
          phone: '55777777777',
          email: 'prov@example.com',
          role: 'PROFESSIONAL',
          isActive: true,
          passwordHash: hash,
          passwordSalt: salt,
          passwordProvisional: true,
          passwordChangedAt: null,
          failedLoginAttempts: 0,
          lockedUntil: null,
          business: { id: businessId, name: 'Test', slug: 'test', type: 'SALON', status: 'ACTIVE', whatsappConnected: false },
        }],
      });

      const res = await request('POST', '/api/auth/login', { email: 'prov@example.com', password: provisionalPassword });

      expect(res.status).toBe(200);
      expect(res.body.data.user.isProvisional).toBe(true);
    });

    it('should allow password change using provisional password as current', async () => {
      const provisionalPassword = generateProvisionalPassword();
      const { hash, salt } = await hashPassword(provisionalPassword);

      seed({
        user: [{
          id: 'user-prov-change',
          businessId,
          name: 'Prov Change',
          phone: '55666666666',
          email: 'provchange@example.com',
          role: 'PROFESSIONAL',
          isActive: true,
          passwordHash: hash,
          passwordSalt: salt,
          passwordProvisional: true,
          passwordChangedAt: null,
        }],
      });

      const token = jwt.sign({ userId: 'user-prov-change', businessId, role: 'PROFESSIONAL' }, env.JWT_SECRET);

      const res = await request('POST', '/api/auth/change-password', { currentPassword: provisionalPassword, newPassword: 'NewPermanentPass123' }, {
        authorization: `Bearer ${token}`,
      });

      expect(res.status).toBe(200);
      expect(writes.some(w => w.model === 'user' && w.method === 'update' && w.args.data.passwordProvisional === false)).toBe(true);
    });
  });

  describe('Login lockout', () => {
    it('should lock after 5 failed attempts', async () => {
      const { hash, salt } = await hashPassword(password);

      seed({
        user: [{
          id: 'user-lock',
          businessId,
          name: 'Lock User',
          phone: '55555555555',
          email: 'lock@example.com',
          role: 'OWNER',
          isActive: true,
          passwordHash: hash,
          passwordSalt: salt,
          passwordProvisional: false,
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          failedLoginAttempts: 4,
          lockedUntil: null,
          business: { id: businessId, name: 'Test', slug: 'test', type: 'SALON', status: 'ACTIVE', whatsappConnected: false },
        }],
      });

      const res = await request('POST', '/api/auth/login', { email: 'lock@example.com', password: 'wrong-password' });

      expect(res.status).toBe(401);
      expect(writes.some(w => w.model === 'user' && w.method === 'update' && w.args.data.failedLoginAttempts === 5 && w.args.data.lockedUntil)).toBe(true);
      expect(redis.del).toHaveBeenCalledWith('refresh:user-lock');
    });

    it('should reject login when locked', async () => {
      const { hash, salt } = await hashPassword(password);

      seed({
        user: [{
          id: 'user-locked',
          businessId,
          name: 'Locked User',
          phone: '55444444444',
          email: 'locked@example.com',
          role: 'OWNER',
          isActive: true,
          passwordHash: hash,
          passwordSalt: salt,
          passwordProvisional: false,
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          failedLoginAttempts: 5,
          lockedUntil: new Date(Date.now() + 60000),
          business: { id: businessId, name: 'Test', slug: 'test', type: 'SALON', status: 'ACTIVE', whatsappConnected: false },
        }],
      });

      const res = await request('POST', '/api/auth/login', { email: 'locked@example.com', password });

      expect(res.status).toBe(429);
      expect(res.body.error.message).toContain('Conta bloqueada');
    });
  });
});

describe('Auth Routes - Manager', () => {
  const managerId = 'manager-1';
  const email = 'admin@example.com';
  const password = 'AdminPass123';

  beforeEach(async () => {
    vi.clearAllMocks();
  });

  describe('POST /api/auth/manager/login', () => {
    it('should login manager successfully', async () => {
      const { hash, salt } = await hashPassword(password);
      seed({
        manager: [{
          id: managerId,
          email: email.toLowerCase(),
          name: 'Administrador',
          passwordHash: hash,
          passwordSalt: salt,
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          isActive: true,
          failedLoginAttempts: 0,
          lockedUntil: null,
        }],
      });

      const res = await request('POST', '/api/auth/manager/login', { email, password });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveProperty('accessToken');
      expect(res.body.data.manager).toMatchObject({
        id: managerId,
        email: email.toLowerCase(),
        name: 'Administrador',
        isProvisional: false,
      });
    });

    it('should reject wrong password', async () => {
      const { hash, salt } = await hashPassword(password);
      seed({
        manager: [{
          id: managerId,
          email: email.toLowerCase(),
          name: 'Administrador',
          passwordHash: hash,
          passwordSalt: salt,
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          isActive: true,
        }],
      });

      const res = await request('POST', '/api/auth/manager/login', { email, password: 'wrong' });
      expect(res.status).toBe(401);
    });

    it('should mark as provisional if password never changed', async () => {
      const { hash, salt } = await hashPassword(password);
      seed({
        manager: [{
          id: managerId,
          email: email.toLowerCase(),
          name: 'Administrador',
          passwordHash: hash,
          passwordSalt: salt,
          passwordChangedAt: null,
          isActive: true,
        }],
      });

      const res = await request('POST', '/api/auth/manager/login', { email, password });
      expect(res.body.data.manager.isProvisional).toBe(true);
    });
  });

  describe('POST /api/auth/manager/change-password', () => {
    const managerToken = jwt.sign({ userId: managerId, businessId: 'manager', role: 'MANAGER', managerId }, env.JWT_SECRET);

    it('should change manager password', async () => {
      const { hash, salt } = await hashPassword(password);
      seed({
        manager: [{
          id: managerId,
          email: email.toLowerCase(),
          name: 'Administrador',
          passwordHash: hash,
          passwordSalt: salt,
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          isActive: true,
        }],
      });

      const res = await request('POST', '/api/auth/manager/change-password', { currentPassword: password, newPassword: 'NewAdminPass456' }, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(writes.some(w => w.model === 'manager' && w.method === 'update' && w.args.data.passwordChangedAt)).toBe(true);
      expect(redis.del).toHaveBeenCalledWith(`refresh:manager:${managerId}`);
    });

    it('should reject wrong current password', async () => {
      const { hash, salt } = await hashPassword(password);
      seed({
        manager: [{
          id: managerId,
          email: email.toLowerCase(),
          name: 'Administrador',
          passwordHash: hash,
          passwordSalt: salt,
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          isActive: true,
        }],
      });

      const res = await request('POST', '/api/auth/manager/change-password', { currentPassword: 'wrong', newPassword: 'NewPass123' }, {
        authorization: `Bearer ${managerToken}`,
      });
      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/auth/manager/me', () => {
    it('should return manager info', async () => {
      const managerToken = jwt.sign({ userId: managerId, businessId: 'manager', role: 'MANAGER', managerId }, env.JWT_SECRET);

      seed({
        manager: [{
          id: managerId,
          email: email.toLowerCase(),
          name: 'Administrador',
          isActive: true,
          lastLoginAt: new Date(),
          passwordChangedAt: new Date(Date.now() - 86_400_000),
          createdAt: new Date(),
        }],
      });

      const res = await request('GET', '/api/auth/manager/me', undefined, {
        authorization: `Bearer ${managerToken}`,
      });

      expect(res.status).toBe(200);
      expect(res.body.data.manager).toMatchObject({
        id: managerId,
        email: email.toLowerCase(),
        name: 'Administrador',
        isProvisional: false,
      });
    });
  });
});