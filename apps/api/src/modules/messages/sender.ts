/** A cada minuto: atualiza a fila de cada estabelecimento e envia o que já venceu. */
import { logger, prisma } from '../../config';
import { serviceNames } from '../../common/services';
import { appointmentScope } from '../../common/tenant';
import { dateOf, timeOf } from '../agenda/agenda.time';
import { bookingUrl, FROM_LINK } from '../booking/config';
import { connector, ConnectionState, SendError } from './connector';
import { confirmUrl } from './link';
import { LATE, plan, returnKey, thanksKey } from './planner';
import { Kind, render, Template, templatesOf } from './templates';

const PER_TICK = 20;
/** Espaço entre um envio e outro, para o número não parecer um robô de disparo. */
const PAUSE = 3000;

export async function textFor(
  message: { businessId: string; clientId: string; appointmentId: string | null; kind: string; dedupeKey?: string; text?: string | null },
  template: Template
): Promise<{ text: string; phone: string; name: string } | { error: string }> {
  const { businessId } = message;
  const [business, client] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId }, select: { name: true, alertPhone: true, slug: true, status: true, settings: true } }),
    prisma.client.findFirst({ where: { id: message.clientId, businessId }, select: { name: true, phone: true, blocked: true } }),
  ]);
  if (!business || !client) return { error: 'Cliente não encontrado' };
  if (message.kind === 'receipt') {
    if (client.blocked) return { error: 'Cliente bloqueado' };
    return message.text ? { text: message.text, phone: client.phone, name: client.name } : { error: 'Recibo sem texto' };
  }
  const toOwner = message.kind === 'owner';
  const toTeam = toOwner || message.kind === 'staff';
  if (toOwner && !business.alertPhone) return { error: 'Falta informar o número que recebe o aviso' };
  if (!toTeam && client.blocked) return { error: 'Cliente bloqueado' };

  const values: Record<string, string> = {
    // A equipe precisa saber quem é: vai o nome inteiro.
    nome: toTeam ? client.name.trim() : client.name.trim().split(/\s+/)[0],
    empresa: business.name,
  };
  // Com o link ligado o cliente marca sozinho; desligado, a frase continua fazendo sentido.
  const booking = bookingUrl(business);
  values.agendar = booking ? `é só tocar aqui:\n\n${booking}` : 'é só chamar aqui.';
  let staffPhone = '';
  if (message.kind === 'return') {
    // O retorno nasce de uma conta paga: confere de novo antes de falar com o cliente.
    const [, comandaId, stamp] = (message.dedupeKey ?? '').split(':');
    const c = await prisma.comanda.findFirst({
      where: { id: comandaId, businessId, status: 'PAID', returnAt: { not: null } },
      select: { id: true, clientId: true, appointmentId: true, paidAt: true, returnAt: true, items: { select: { kind: true, serviceId: true, name: true } } },
    });
    if (!c || returnKey(c.id, c.returnAt!) !== `return:${comandaId}:${stamp}`) return { error: 'O retorno foi desfeito' };
    const booked = await prisma.appointment.count({
      where: {
        ...appointmentScope(businessId),
        clientId: c.clientId,
        id: { not: c.appointmentId ?? '' },
        status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED'] },
        startTime: { gt: c.paidAt ?? new Date(0) },
      },
    });
    if (booked) return { error: 'O cliente já marcou um novo horário' };
    const names = [...new Set(c.items.filter((i) => i.kind === 'SERVICE').map((i) => i.name.trim()))];
    values.servico = names.length ? names.slice(0, 2).join(' e ') : 'atendimento';
  } else if (message.kind === 'thanks') {
    const [, comandaId, stamp] = (message.dedupeKey ?? '').split(':');
    const c = await prisma.comanda.findFirst({
      where: { id: comandaId, businessId, status: 'PAID', paidAt: { not: null } },
      select: { id: true, paidAt: true, items: { select: { kind: true, name: true } } },
    });
    if (!c || thanksKey(c.id, c.paidAt!) !== `thanks:${comandaId}:${stamp}`) return { error: 'O pagamento foi desfeito' };
    const names = [...new Set(c.items.filter((i) => i.kind === 'SERVICE').map((i) => i.name.trim()))];
    values.servico = names.length ? names.slice(0, 2).join(' e ') : 'atendimento';
  } else if (message.appointmentId) {
    const a = await prisma.appointment.findFirst({
      where: { id: message.appointmentId, ...appointmentScope(businessId) },
      include: { service: { select: { name: true } }, professional: { select: { name: true, phone: true } } },
    });
    if (!a) return { error: 'O horário não existe mais' };
    if (a.startTime <= new Date()) return { error: 'O horário já passou' };
    const [, month, day] = dateOf(a.startTime).split('-');
    values.data = `${day}/${month}`;
    values.hora = timeOf(a.startTime);
    values.servico = await serviceNames(businessId, a.service.name, a.extraServiceIds);
    values.profissional = a.professional.name.trim().split(/\s+/)[0];
    if (toTeam) {
      // A chave do aviso guarda o que o cliente fez; sem ela, vale a situação do horário.
      const cancelled = message.dedupeKey?.endsWith(':cancel') || (!message.dedupeKey?.endsWith(':new') && a.status === 'CANCELLED');
      values.situacao = cancelled ? 'Horário cancelado pelo cliente' : 'Novo horário pelo link';
      const note = a.notes?.startsWith(`${FROM_LINK}: `) ? a.notes.slice(FROM_LINK.length + 2).trim() : '';
      values.observacao = note ? `\n\n📝 ${note}` : '';
      staffPhone = a.professional.phone;
    }
    if (template.content.includes('{link}')) {
      values.link = confirmUrl(a.id, a.startTime);
      if (!values.link) return { error: 'O endereço do site não está configurado no servidor' };
    }
  }
  const phone = toOwner ? business.alertPhone! : message.kind === 'staff' ? staffPhone : client.phone;
  if (!phone) return { error: 'O profissional está sem WhatsApp no cadastro da equipe' };
  return { text: render(template.content, values), phone, name: client.name };
}

async function sendDue(businessId: string, instance: string, state: ConnectionState, now: Date) {
  const due = await prisma.outboxMessage.findMany({
    where: { businessId, status: 'PENDING', scheduledFor: { lte: now } },
    orderBy: { scheduledFor: 'asc' },
    take: PER_TICK,
  });
  if (!due.length) return;
  const templates = await templatesOf(businessId);

  let sent = 0;
  for (const message of due) {
    const fail = (error: string) =>
      prisma.outboxMessage.updateMany({ where: { id: message.id, businessId }, data: { status: 'FAILED', error } });

    if (state !== 'connected') {
      // Espera a conexão voltar; passado o prazo, desiste e mostra o motivo.
      if (now.getTime() - message.scheduledFor.getTime() > LATE) await fail('O WhatsApp estava desconectado');
      continue;
    }
    // Marca antes de enviar, para nunca mandar duas vezes.
    const claimed = await prisma.outboxMessage.updateMany({
      where: { id: message.id, businessId, status: 'PENDING' },
      data: { status: 'SENDING' },
    });
    if (!claimed.count) continue;

    const content = await textFor(message, templates[message.kind as Kind]);
    if ('error' in content) {
      await fail(content.error);
      continue;
    }
    try {
      if (sent++) await new Promise((r) => setTimeout(r, PAUSE));
      await connector.send(instance, content.phone, content.text);
      await prisma.outboxMessage.updateMany({
        where: { id: message.id, businessId },
        data: { status: 'SENT', sentAt: new Date(), text: content.text, error: null },
      });
    } catch (e) {
      logger.warn({ businessId, outboxId: message.id }, 'Mensagem de WhatsApp não enviada');
      await fail(e instanceof SendError ? e.message : 'Não foi possível enviar');
    }
  }
}

/** Guarda no cadastro se está conectado; a primeira data de conexão liga a fila. */
export async function remember(businessId: string, connected: boolean): Promise<void> {
  await prisma.business.update({ where: { id: businessId }, data: { whatsappConnected: connected } });
  if (connected) {
    await prisma.business.updateMany({
      where: { id: businessId, whatsappConnectedAt: null },
      data: { whatsappConnectedAt: new Date() },
    });
  }
}

export async function tick(): Promise<void> {
  // Envio interrompido no meio (servidor reiniciado): não reenvia sozinho.
  await prisma.outboxMessage.updateMany({
    where: { status: 'SENDING', updatedAt: { lt: new Date(Date.now() - 10 * 60_000) } },
    data: { status: 'FAILED', error: 'Envio interrompido. Confira no celular antes de reenviar.' },
  });

  const businesses = await prisma.business.findMany({
    where: { whatsappInstanceId: { not: null }, status: { in: ['ACTIVE', 'PENDING'] } },
    select: { id: true, whatsappInstanceId: true, whatsappConnected: true },
  });
  for (const b of businesses) {
    try {
      const { state } = await connector.state(b.whatsappInstanceId!);
      if ((state === 'connected') !== b.whatsappConnected) await remember(b.id, state === 'connected');
      const fresh = await prisma.business.findUnique({ where: { id: b.id }, select: { whatsappConnectedAt: true } });
      if (!fresh?.whatsappConnectedAt) continue;
      const now = new Date();
      await plan(b.id, fresh.whatsappConnectedAt, now);
      await sendDue(b.id, b.whatsappInstanceId!, state, now);
    } catch (error) {
      logger.error({ businessId: b.id, err: (error as Error).message }, 'Falha na fila do WhatsApp');
    }
  }
}

let running = false;

export function initMessageSender(): void {
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await tick();
    } catch (error) {
      logger.error({ err: (error as Error).message }, 'Falha na fila do WhatsApp');
    } finally {
      running = false;
    }
  };
  setInterval(run, 60_000).unref();
  setTimeout(run, 5_000).unref();
}
