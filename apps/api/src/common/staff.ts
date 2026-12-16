import type { Request } from 'express';

/** Dono e administrador veem tudo. Os demais são colaboradores. */
export function isStaff(role: string | undefined): boolean {
  return role !== 'OWNER' && role !== 'ADMIN';
}

/** O id do colaborador, para filtrar o que é dele. Vazio para o dono. */
export function staffId(req: Request): string | undefined {
  return isStaff(req.user!.role) ? req.user!.userId : undefined;
}

const ID = '[a-z0-9_-]+';

/**
 * Tudo o que um colaborador pode chamar. O que não está aqui é negado,
 * então uma rota nova nasce fechada para ele.
 */
const PERMITIDO: Array<[string, RegExp]> = [
  ['GET', /^\/api\/auth\/me$/],
  ['POST', /^\/api\/auth\/(logout|change-password)$/],
  ['GET', /^\/api\/agenda(\/free)?$/],
  ['POST', /^\/api\/agenda\/appointments$/],
  ['PUT', new RegExp(`^/api/agenda/appointments/${ID}$`)],
  ['POST', new RegExp(`^/api/agenda/appointments/${ID}/status$`)],
  ['GET', /^\/api\/clients$/],
  ['GET', new RegExp(`^/api/clients/(?!summary$|birthdays$|inactive$)${ID}$`)],
  ['POST', /^\/api\/clients$/],
  ['GET', /^\/api\/analytics\/me$/],
  ['GET', /^\/api\/comandas(\/(forms|catalog))?$/],
  ['GET', /^\/api\/comandas\/commissions$/],
  ['GET', new RegExp(`^/api/comandas/commissions/${ID}$`)],
  ['GET', new RegExp(`^/api/comandas/${ID}$`)],
  ['POST', /^\/api\/comandas\/quick$/],
  ['POST', new RegExp(`^/api/comandas/open/${ID}$`)],
  ['POST', new RegExp(`^/api/comandas/${ID}/(items|pay|return|receipt)$`)],
  ['DELETE', new RegExp(`^/api/comandas/${ID}/items/${ID}$`)],
  ['PUT', new RegExp(`^/api/comandas/${ID}/discount$`)],
];

export function staffMayCall(method: string, url: string): boolean {
  const path = url.split('?')[0].replace(/\/+$/, '').toLowerCase();
  return PERMITIDO.some(([m, p]) => m === String(method).toUpperCase() && p.test(path));
}
