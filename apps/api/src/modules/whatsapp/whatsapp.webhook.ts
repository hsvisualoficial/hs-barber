import { createHmac } from 'node:crypto';
import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../../config';
import { SYSTEM_INSTANCE_NAME } from './whatsapp.service';

// Credencial exclusiva da integração. Não pode autenticar um usuário no painel.
const signingKey = createHmac('sha256', env.JWT_SECRET).update('hs-barber/whatsapp/webhook').digest();
const audience = 'whatsapp-webhook';

export function webhookHeaders(businessId: string | null, instance: string) {
  const token = jwt.sign({ businessId, instance }, signingKey, { audience });
  return { authorization: 'Bearer ' + token };
}

export const authenticateWebhook: RequestHandler = (req, res, next) => {
  const token = req.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return res.sendStatus(401);
  try {
    const payload = jwt.verify(token, signingKey, { audience, algorithms: ['HS256'] });
    if (typeof payload === 'string' || typeof payload.instance !== 'string' || !payload.instance) {
      return res.sendStatus(401);
    }
    const { businessId, instance } = payload;
    if (req.body?.instance !== instance ||
        (req.body.businessId !== undefined && req.body.businessId !== businessId)) {
      return res.sendStatus(404);
    }
    // A conexão de login do sistema não pertence a nenhum estabelecimento.
    if (instance === SYSTEM_INSTANCE_NAME && businessId === null) return res.sendStatus(200);
    if (typeof businessId !== 'string' || !businessId || instance === SYSTEM_INSTANCE_NAME) {
      return res.sendStatus(401);
    }
    req.user = { businessId, userId: instance, role: 'WEBHOOK' };
  } catch {
    return res.sendStatus(401);
  }
  next();
};
