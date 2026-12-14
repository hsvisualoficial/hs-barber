import type { Request } from 'express';
import { AuthorizationError } from './errors';

/** Só o dono (ou administrador) muda os dados do estabelecimento. */
export function ownerOnly(req: Request) {
  if (req.user!.role !== 'OWNER' && req.user!.role !== 'ADMIN') {
    throw new AuthorizationError('Só o dono do estabelecimento pode mudar isto.');
  }
}
