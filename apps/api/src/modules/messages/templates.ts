/** As mensagens automáticas, com o texto que já vem pronto. */
import { prisma } from '../../config';

export const KINDS = ['booking', 'confirm', 'reminder', 'birthday'] as const;
export type Kind = (typeof KINDS)[number];

const DAY = 1440;

export const DEFAULTS: Record<Kind, { name: string; active: boolean; offset: number | null; offsets: number[]; content: string }> = {
  booking: {
    name: 'Reserva feita',
    active: true,
    offset: null,
    offsets: [],
    content:
      'Olá, {nome}! 👋\n\nSeu horário está *marcado*.\n\n📅 {data} às *{hora}*\n\n✂️ {servico} com {profissional}\n\nAté lá!\n\n*{empresa}*',
  },
  confirm: {
    name: 'Confirmar presença',
    active: true,
    offset: DAY,
    offsets: [DAY, 2 * DAY],
    content:
      'Olá, {nome}! 👋\n\nVocê tem horário em *{data} às {hora}*.\n\n✂️ {servico} com {profissional}\n\nConfirme ou cancele aqui:\n\n{link}\n\n*{empresa}*',
  },
  reminder: {
    name: 'Lembrete',
    active: true,
    offset: 120,
    offsets: [60, 120, 180],
    content:
      'Olá, {nome}! 👋\n\nSeu horário é *hoje às {hora}*.\n\n✂️ {servico} com {profissional}\n\nAté já!\n\n*{empresa}*',
  },
  birthday: {
    name: 'Aniversário',
    active: false,
    offset: null,
    offsets: [],
    content: 'Parabéns, {nome}! 🎉\n\nHoje o dia é seu.\n\nUm abraço de toda a equipe da *{empresa}*.',
  },
};

export const typeOf = (kind: Kind) => `wa_${kind}`;

export interface Template {
  kind: Kind;
  name: string;
  active: boolean;
  offsetMinutes: number | null;
  activeSince: Date | null;
  content: string;
}

/** O que o estabelecimento salvou, completado com o padrão. */
export async function templatesOf(businessId: string): Promise<Record<Kind, Template>> {
  const rows = await prisma.messageTemplate.findMany({ where: { businessId, type: { in: KINDS.map(typeOf) } } });
  return Object.fromEntries(
    KINDS.map((kind) => {
      const base = DEFAULTS[kind];
      const row = rows.find((r) => r.type === typeOf(kind));
      return [
        kind,
        {
          kind,
          name: base.name,
          active: row ? row.isActive : base.active,
          offsetMinutes: row?.offsetMinutes ?? base.offset,
          activeSince: row?.activeSince ?? null,
          content: row?.content ?? base.content,
        },
      ];
    })
  ) as Record<Kind, Template>;
}

/** Troca {nome}, {hora}... pelo que vale para este cliente. O que não existir fica vazio. */
export function render(content: string, values: Record<string, string>): string {
  return content.replace(/\{(nome|hora|data|servico|profissional|empresa|link)\}/g, (_, k) => values[k] ?? '');
}
