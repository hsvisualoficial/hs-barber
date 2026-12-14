import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config';
import { AuthenticationError, NotFoundError, AuthorizationError } from '../errors';
import type { JWTPayload } from '@bela360/shared';
import { UserRole } from '@prisma/client';
import { loadSession } from './session';
import { isStaff, staffMayCall } from '../staff';

function issuedBeforePasswordChange(token: unknown, changedAt?: Date | null): boolean {
  const iat = (token as { iat?: number }).iat;
  return !!changedAt && typeof iat === 'number' && iat < Math.floor(changedAt.getTime() / 1000);
}

const PROVISIONAL_ALLOWED_PATHS = ['/api/auth/change-password', '/api/auth/me', '/api/auth/logout'];

export async function authMiddleware(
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

    // Conferido a cada acesso: sair, trocar senha e bloquear valem na hora
    const user = await loadSession(decoded.userId, decoded.businessId);
    if (!user || !user.isActive) {
      throw new AuthenticationError('Sessão encerrada. Faça login novamente.');
    }

    if (user.business?.status === 'BLOCKED') {
      throw new AuthorizationError('Estabelecimento bloqueado. Entre em contato com o suporte.');
    }

    // Token emitido antes da última troca de senha deixa de valer
    if (issuedBeforePasswordChange(decoded, user.passwordChangedAt)) {
      throw new AuthenticationError('Senha alterada. Faça login novamente.');
    }

    // Check provisional password - only allow change-password, me, logout, refresh
    const isProvisional = user.passwordProvisional === true;
    // req.path vem sem o prefixo do roteador; comparar o endereço completo.
    const path = (req.originalUrl ?? '').split('?')[0].replace(/\/+$/, '').toLowerCase();
    const isAllowedPath = PROVISIONAL_ALLOWED_PATHS.includes(path);
    if (isProvisional && !isAllowedPath) {
      throw new AuthorizationError('Senha provisória detectada. Você deve alterar sua senha antes de continuar.');
    }

    // Vale o papel que está no banco agora, não o que estava quando o token saiu.
    const role = user.role ?? decoded.role;
    if (isStaff(role)) {
      // Sem acesso liberado pelo dono, nem o código por WhatsApp serve.
      if (user.passwordHash === null) {
        throw new AuthenticationError('Seu acesso não está liberado.');
      }
      if (!staffMayCall(req.method, req.originalUrl ?? '')) {
        throw new AuthorizationError('Seu acesso não permite isto.');
      }
    }

    req.user = {
      userId: decoded.userId,
      businessId: decoded.businessId,
      role,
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
