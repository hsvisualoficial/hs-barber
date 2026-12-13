import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config';
import { AuthenticationError, NotFoundError } from '../errors';
import type { JWTPayload } from '@bela360/shared';
import { UserRole } from '@prisma/client';

export function authMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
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

    const decoded = jwt.verify(token, env.JWT_SECRET) as JWTPayload;
    // Prisma omite filtros undefined. Nunca encaminhar um token sem escopo.
    if (
      typeof decoded.businessId !== 'string' || !decoded.businessId.trim() ||
      typeof decoded.userId !== 'string' || !decoded.userId.trim() ||
      !Object.values(UserRole).includes(decoded.role)
    ) {
      throw new AuthenticationError('Token inválido');
    }

    for (const supplied of [req.body?.businessId, req.query?.businessId]) {
      if (supplied !== undefined && supplied !== decoded.businessId) {
        throw new NotFoundError('Estabelecimento');
      }
    }

    req.user = {
      userId: decoded.userId,
      businessId: decoded.businessId,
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
