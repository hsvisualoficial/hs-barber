import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env, prisma, redis } from '../../config';
import { AuthenticationError, AuthorizationError } from '../errors';
import type { JWTPayload } from '@bela360/shared';

const MANAGER_PROVISIONAL_ALLOWED_PATHS = ['/api/auth/manager/change-password', '/api/auth/manager/me', '/api/auth/manager/logout'];

export async function managerAuthMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      throw new AuthenticationError('Token não fornecido');
    }

    const parts = authHeader.split(' ');

    if (parts.length !== 2) {
      throw new AuthenticationError('Token mal formatado');
    }

    const [scheme, token] = parts;

    if (!/^Bearer$/i.test(scheme)) {
      throw new AuthenticationError('Token mal formatado');
    }

    const decoded = jwt.verify(token, env.JWT_SECRET) as JWTPayload & { managerId?: string };

    if (!decoded.managerId || typeof decoded.managerId !== 'string') {
      throw new AuthenticationError('Token de gestor inválido');
    }

    if (decoded.businessId !== 'manager') {
      throw new AuthenticationError('Token de gestor inválido');
    }

    // Sessão encerrada (sair, trocar senha, bloqueio) derruba o acesso na hora
    const refreshKey = `refresh:manager:${decoded.managerId}`;
    const storedRefresh = await redis.get(refreshKey);
    if (!storedRefresh) {
      throw new AuthenticationError('Sessão expirada ou revogada. Faça login novamente.');
    }

    // Fetch manager to check status
    const manager = await prisma.manager.findUnique({
      where: { id: decoded.managerId },
    });

    if (!manager) {
      throw new AuthenticationError('Gestor não encontrado');
    }

    if (!manager.isActive) {
      throw new AuthorizationError('Conta de gestor desativada');
    }

    const issuedAt = (decoded as { iat?: number }).iat ?? 0;
    if (manager.passwordChangedAt && issuedAt < Math.floor(manager.passwordChangedAt.getTime() / 1000)) {
      throw new AuthenticationError('Senha alterada. Faça login novamente.');
    }

    // Check provisional password - only allow change-password, me, logout, refresh
    const isProvisional = !manager.passwordChangedAt;
    // req.path vem sem o prefixo do roteador; comparar o endereço completo.
    const path = (req.originalUrl ?? '').split('?')[0].replace(/\/+$/, '').toLowerCase();
    const isAllowedPath = MANAGER_PROVISIONAL_ALLOWED_PATHS.includes(path);
    if (isProvisional && !isAllowedPath) {
      throw new AuthorizationError('Senha provisória detectada. Você deve alterar sua senha antes de continuar.');
    }

    req.manager = {
      managerId: decoded.managerId,
      role: decoded.role,
    };

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new AuthenticationError('Token inválido'));
      return;
    }

    if (error instanceof jwt.TokenExpiredError) {
      next(new AuthenticationError('Token expirado'));
      return;
    }

    next(error);
  }
}

// Extend Express Request type
declare global {
  namespace Express {
    interface Request {
      manager?: {
        managerId: string;
        role: string;
      };
    }
  }
}