import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authMiddleware } from './auth.middleware';
import { AuthenticationError } from '../errors';
import jwt from 'jsonwebtoken';
import type { Response } from 'express';

// Mock dependencies
vi.mock('./session', () => ({
  loadSession: vi.fn(async () => ({ isActive: true, passwordProvisional: false, business: { status: 'ACTIVE' } })),
}));
vi.mock('../../config', () => ({
  env: {
    JWT_SECRET: 'test-secret-key',
  },
}));

describe('authMiddleware', () => {
  let mockReq: any;
  let mockRes: any;
  let mockNext: any;

  beforeEach(() => {
    mockReq = {
      headers: {},
    };
    mockRes = {};
    mockNext = vi.fn();
  });

  it('should populate req.user when valid JWT is provided', async () => {
    const token = jwt.sign(
      {
        userId: 'user-123',
        businessId: 'business-456',
        role: 'ADMIN',
        phone: '+123456789',
      },
      'test-secret-key'
    );

    mockReq.headers.authorization = `Bearer ${token}`;

    await authMiddleware(mockReq, mockRes, mockNext);

    expect(mockReq.user).toEqual({
      userId: 'user-123',
      businessId: 'business-456',
      role: 'ADMIN',
    });
    expect(mockNext).toHaveBeenCalledWith();
  });

  it('should throw error when no authorization header is provided', async () => {
    await authMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    expect(mockNext.mock.calls[0][0].message).toBe('Token não fornecido');
  });

  it('should throw error when token is malformed', async () => {
    mockReq.headers.authorization = 'InvalidToken';

    await authMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    expect(mockNext.mock.calls[0][0].message).toBe('Token mal formatado');
  });

  it('should throw error when authorization scheme is not Bearer', async () => {
    mockReq.headers.authorization = 'Basic invalid-token';

    await authMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    expect(mockNext.mock.calls[0][0].message).toBe('Token mal formatado');
  });

  it('should throw error when token is invalid', async () => {
    mockReq.headers.authorization = 'Bearer invalid.jwt.token';

    await authMiddleware(mockReq, mockRes, mockNext);

    expect(mockNext).toHaveBeenCalledWith(expect.any(AuthenticationError));
    expect(mockNext.mock.calls[0][0].message).toBe('Token inválido');
  });

  it('should support multiple user roles', async () => {
    const token = jwt.sign(
      {
        userId: 'user-789',
        businessId: 'business-abc',
        role: 'PROFESSIONAL',
        phone: '+987654321',
      },
      'test-secret-key'
    );

    mockReq.headers.authorization = `Bearer ${token}`;
    mockReq.method = 'GET';
    mockReq.originalUrl = '/api/agenda?date=2026-12-14';

    await authMiddleware(mockReq, mockRes, mockNext);

    expect(mockReq.user.role).toBe('PROFESSIONAL');
    expect(mockNext).toHaveBeenCalledWith();
  });
});

describe('Multi-tenant isolation', () => {
  it('should correctly separate users from different businesses', async () => {
    const businessAToken = jwt.sign(
      { userId: 'user-A', businessId: 'business-A', role: 'ADMIN', phone: '+111' },
      'test-secret-key'
    );

    const businessBToken = jwt.sign(
      { userId: 'user-B', businessId: 'business-B', role: 'ADMIN', phone: '+222' },
      'test-secret-key'
    );

    const reqA: any = { headers: { authorization: `Bearer ${businessAToken}` } };
    const reqB: any = { headers: { authorization: `Bearer ${businessBToken}` } };

    const mockNextA = vi.fn();
    const mockNextB = vi.fn();

    await authMiddleware(reqA, {} as Response, mockNextA);
    await authMiddleware(reqB, {} as Response, mockNextB);

    // Each user should only have access to their own business
    expect(reqA.user.businessId).toBe('business-A');
    expect(reqA.user.userId).toBe('user-A');

    expect(reqB.user.businessId).toBe('business-B');
    expect(reqB.user.userId).toBe('user-B');

    // Users from different businesses should have different businessIds
    expect(reqA.user.businessId).not.toBe(reqB.user.businessId);
  });
});
