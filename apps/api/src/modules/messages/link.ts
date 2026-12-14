/** Link de confirmar ou cancelar. Vale só para o horário que foi enviado. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from '../../config';

const key = () => createHmac('sha256', env.JWT_SECRET).update('hs-barber/confirm-link').digest();

const sign = (id: string, start: Date) =>
  createHmac('sha256', key()).update(`${id}|${start.getTime()}`).digest('base64url').slice(0, 22);

export const tokenFor = (id: string, start: Date) => `${id}.${sign(id, start)}`;

export const idOfToken = (token: string) => /^([a-z0-9_-]{1,40})\.[\w-]{22}$/i.exec(token)?.[1];

export function tokenMatches(token: string, id: string, start: Date): boolean {
  const expected = Buffer.from(tokenFor(id, start));
  const given = Buffer.from(token);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Vazio quando o endereço do site não foi configurado no servidor. */
export function confirmUrl(id: string, start: Date): string {
  const site = env.FRONTEND_URL.replace(/\/+$/, '');
  if (env.NODE_ENV === 'production' && site.includes('localhost')) return '';
  return `${site}/c/${tokenFor(id, start)}`;
}
