/** O que o dono escolhe para o link de agendamento. Fica em `settings.link` do estabelecimento. */
import { BusinessStatus } from '@prisma/client';
import { env } from '../../config';

export const NOTICE_HOURS = [1, 2, 24] as const;
export const WINDOW_DAYS = [15, 30, 60] as const;

export interface LinkConfig {
  ativo: boolean;
  antecedencia: (typeof NOTICE_HOURS)[number];
  dias: (typeof WINDOW_DAYS)[number];
}

/** Começa desligado: nada fica público sem o dono ligar. */
export function linkConfig(settings: unknown): LinkConfig {
  const link = ((settings ?? {}) as { link?: Partial<LinkConfig> }).link ?? {};
  return {
    ativo: link.ativo === true,
    antecedencia: NOTICE_HOURS.find((h) => h === link.antecedencia) ?? 1,
    dias: WINDOW_DAYS.find((d) => d === link.dias) ?? 30,
  };
}

const CLOSED: BusinessStatus[] = ['BLOCKED', 'SUSPENDED', 'CANCELLED'];

/** Endereço público para marcar; vazio se o link estiver desligado ou o site sem endereço. */
export function bookingUrl(business: { slug: string; status?: BusinessStatus; settings: unknown }): string {
  if (!linkConfig(business.settings).ativo || (business.status && CLOSED.includes(business.status))) return '';
  const site = env.FRONTEND_URL.replace(/\/+$/, '');
  if (env.NODE_ENV === 'production' && site.includes('localhost')) return '';
  return `${site}/agendar/${business.slug}`;
}

export const isClosed = (status: BusinessStatus) => CLOSED.includes(status);

/** Começo da observação de todo horário marcado pelo próprio cliente. */
export const FROM_LINK = 'Marcado pelo link';
