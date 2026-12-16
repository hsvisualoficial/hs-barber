/** As mensagens automáticas, com o texto que já vem pronto. */
import { prisma } from '../../config';

export const KINDS = ['booking', 'confirm', 'reminder', 'rescheduled', 'cancelled', 'birthday', 'return', 'thanks', 'owner', 'staff'] as const;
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
  rescheduled: {
    name: 'Horário remarcado',
    active: true,
    offset: null,
    offsets: [],
    content:
      'Olá, {nome}! 👋\n\nSeu horário foi *remarcado*.\n\n📅 Agora é {data} às *{hora}*\n\n✂️ {servico} com {profissional}\n\n*{empresa}*',
  },
  cancelled: {
    name: 'Horário cancelado',
    active: true,
    offset: null,
    offsets: [],
    content:
      'Olá, {nome}.\n\nSeu horário de *{data} às {hora}* foi *cancelado*.\n\n✂️ {servico} com {profissional}\n\nPara marcar de novo, {agendar}\n\n*{empresa}*',
  },
  birthday: {
    name: 'Aniversário',
    active: false,
    offset: null,
    offsets: [],
    content:
      'Parabéns, {nome}! 🎉\n\nHoje o dia é seu.\n\nUm abraço de toda a equipe da *{empresa}*.\n\nQuer comemorar com um horário? Para marcar, {agendar}',
  },
  return: {
    name: 'Retorno do cliente',
    active: false,
    offset: null,
    offsets: [],
    content:
      'Olá, {nome}! 👋\n\nJá faz um tempinho desde seu último *{servico}*.\n\nQue tal garantir o próximo?\n\nPara marcar, {agendar}\n\n*{empresa}*',
  },
  thanks: {
    name: 'Pós-atendimento',
    active: false,
    offset: 180,
    offsets: [60, 180, DAY],
    content:
      'Obrigado pela visita, {nome}! 😊\n\nFoi um prazer atender você.\n\nSe gostou, conta para a gente: a sua opinião ajuda muito.\n\nPara o próximo horário, {agendar}\n\n*{empresa}*',
  },
  // Os dois abaixo vão para a equipe, não para o cliente.
  owner: {
    name: 'Aviso para você',
    active: false,
    offset: null,
    offsets: [],
    content: '🔔 *{situacao}*\n\n👤 {nome}\n\n📅 {data} às *{hora}*\n\n✂️ {servico} com {profissional}{observacao}',
  },
  staff: {
    name: 'Aviso ao profissional',
    active: false,
    offset: null,
    offsets: [],
    content: 'Olá, {profissional}!\n\n🔔 *{situacao}*\n\n👤 {nome}\n\n📅 {data} às *{hora}*\n\n✂️ {servico}{observacao}',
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

/** Textos prontos antigos: quem salvou sem mudar nada recebe o novo. */
const OLD: Partial<Record<Kind, string>> = {
  birthday: 'Parabéns, {nome}! 🎉\n\nHoje o dia é seu.\n\nUm abraço de toda a equipe da *{empresa}*.',
  cancelled: DEFAULTS.cancelled.content.replace('{agendar}', 'é só chamar aqui.'),
  owner: '⚠️ *Horário cancelado pelo cliente*\n\n👤 {nome}\n\n📅 {data} às *{hora}*\n\n✂️ {servico} com {profissional}',
};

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
          content: row?.content && row.content !== OLD[kind] ? row.content : base.content,
        },
      ];
    })
  ) as Record<Kind, Template>;
}

/** Troca {nome}, {hora}... pelo que vale para este cliente. O que não existir fica vazio. */
export function render(content: string, values: Record<string, string>): string {
  return content.replace(/\{(nome|hora|data|servico|profissional|empresa|link|agendar|situacao|observacao)\}/g, (_, k) => values[k] ?? '');
}
