import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, env, prisma, queued, request, seed, whatsapp, workers, writes } from '../../test/tenant';
import { webhookHeaders } from './whatsapp.webhook';
import { createAppointment } from './availability.service';

const base = '/api/whatsapp';
const phone = '5511999999999';
const instance = 'bela360_a';
const headers = webhookHeaders(A, instance);
const businessA = { id: A, name: 'A', slug: 'a', whatsappInstanceId: instance, whatsappConnected: true };
const client = { businessId: A, id: 'client-A', phone };
const service = { businessId: A, id: 'svc-A', name: 'corte', duration: 30 };
const professional = { businessId: A, id: 'pro-A', name: 'A' };
const appointment = {
  businessId: A, id: 'apt-A', business: businessA, client, clientId: client.id,
  professional, service, status: 'PENDING', startTime: new Date('2035-01-01T10:00:00'),
};

beforeEach(() => {
  seed({
    business: [businessA, { ...businessA, id: B, slug: 'b', whatsappInstanceId: 'bela360_b' }],
    user: [professional, { id: 'pro-B', businessId: B }],
    client: [client, { id: 'client-B', phone, businessId: B }],
    service: [service, { id: 'svc-B', businessId: B, duration: 30 }],
    appointment: [
      appointment,
      { ...appointment, id: 'apt-B', businessId: B, client: { ...client, businessId: B } },
      { ...appointment, id: 'other', clientId: 'other', client: { ...client, phone: '5588999999999' } },
    ],
    message: [
      { id: '1', businessId: A, whatsappMessageId: 'msg-A', clientId: client.id },
      { id: '2', businessId: B, whatsappMessageId: 'msg-B', clientId: 'client-B' },
    ],
  });
});

function untouched() {
  expect(writes).toHaveLength(0);
  expect(queued).not.toHaveBeenCalled();
  for (const call of Object.values(whatsapp)) expect(call).not.toHaveBeenCalled();
}

describe('WhatsApp de cada estabelecimento', () => {
  for (const [method, route] of [
    ['POST', 'connect'], ['GET', 'status'], ['GET', 'qrcode'], ['POST', 'send'], ['POST', 'disconnect'],
  ]) {
    function call(id: string) {
      return route === 'connect' || route === 'send'
        ? request(method, base + '/' + route, { businessId: id, phone, message: 'Olá' })
        : request(method, base + '/' + route + '/' + id);
    }
    it(route + ' recusa B sem acessar a integração', async () => {
      expect((await call(B)).status).toBe(404);
      expect(prisma.business.findUnique).not.toHaveBeenCalled();
      untouched();
    });
    it(route + ' usa A', async () => {
      expect((await call(A)).status).toBe(200);
      expect(prisma.business.findUnique).toHaveBeenCalledWith({ where: { id: A } });
      if (route === 'connect') {
        const configured = whatsapp.configureWebhook.mock.calls[0][0].headers;
        const res = await request('POST', base + '/webhook', {
          event: 'connection.update', instance, data: { state: 'open' },
        }, configured);
        expect(res.status).toBe(200);
        expect(db.business[0].whatsappConnected).toBe(true);
      }
      if (route === 'send') expect(db.message.at(-1)?.businessId).toBe(A);
      if (route === 'disconnect') expect(db.business[0].whatsappConnected).toBe(false);
      expect(db.business[1].whatsappConnected).toBe(true);
    });
  }
  it('ignora a ausência de businessId no pedido e usa somente o token', async () => {
    expect((await request('POST', base + '/send', { phone, message: 'Olá' })).status).toBe(200);
    expect(db.message.at(-1)?.businessId).toBe(A);
  });
  it('rejeita estabelecimento divergente na query', async () => {
    expect((await request('POST', base + '/connect?businessId=' + B, {})).status).toBe(404);
    untouched();
  });
});

describe('Rotas de sistema', () => {
  for (const [method, route] of [['POST', 'setup'], ['GET', 'status'], ['GET', 'qrcode']]) {
    it(route + ' exige a chave no cabeçalho mesmo com login normal', async () => {
      const path = base + '/system/' + route;
      expect((await request(method, path)).status).toBe(401);
      expect((await request(method, path, undefined, { 'x-api-key': 'errada' })).status).toBe(401);
      expect((await request(method, path + '?apiKey=' + env.EVOLUTION_API_KEY)).status).toBe(401);
      untouched();
      expect((await request(method, path, undefined, { 'x-api-key': env.EVOLUTION_API_KEY })).status).toBe(200);
    });
  }
});

function notify(event: string, data: unknown, name = instance) {
  return request('POST', base + '/webhook', { instance: name, event, data }, headers);
}
function inbound(choice: string) {
  const message = choice.startsWith('book_')
    ? { listResponseMessage: { title: 'item', singleSelectReply: { selectedRowId: choice } } }
    : { buttonsResponseMessage: { selectedButtonId: choice, selectedDisplayText: 'item' } };
  return { key: { id: 'inbound', remoteJid: phone + '@s.whatsapp.net' }, message };
}

describe('Notificações da integração', () => {
  it('recusa o login do painel como credencial de webhook e a conexão de B com credencial de A', async () => {
    expect((await request('POST', base + '/webhook', { instance })).status).toBe(401);
    expect((await notify('connection.update', { state: 'close' }, 'bela360_b')).status).toBe(404);
    untouched();
    expect((await notify('connection.update', { state: 'close' }, instance)).status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(db.business.map(b => b.whatsappConnected)).toEqual([false, true]);
  });
  it('não aceita a credencial da integração no painel', async () => {
    expect((await request('GET', '/api/business', undefined, headers)).status).toBe(401);
    untouched();
  });
  it('confere todas as mensagens antes de atualizar a primeira', async () => {
    const status = (id: string) => ({ key: { id }, update: { status: 'READ' } });
    expect((await notify('messages.update', [status('msg-A'), status('msg-B')])).status).toBe(404);
    untouched();
    expect((await notify('messages.update', status('msg-A'))).status).toBe(200);
    expect(db.message.map(m => m.status)).toEqual(['READ', undefined]);
  });
  it.each(['confirm_apt-B', 'cancel_apt-B', 'reschedule_apt-B', 'cancel_other', 'professional_pro-B', 'book_service_svc-B'])(
    'rejeita seleção alheia antes de gravar ou enviar à fila (%s)', async choice => {
      const res = await notify('messages.upsert', [inbound('menu'), inbound(choice)]);
      expect(res.status).toBe(404);
      untouched();
    });
  it.each(['confirm_apt-A', 'cancel_apt-A', 'reschedule_apt-A', 'professional_pro-A', 'book_service_svc-A'])(
    'aceita seleção própria (%s)', async choice => {
      expect((await notify('messages.upsert', inbound(choice))).status).toBe(200);
      expect(queued).toHaveBeenCalledWith('process-message', expect.objectContaining({ businessId: A, clientId: client.id }));
      expect(db.message.at(-1)?.businessId).toBe(A);
    });
});

describe('Processamento das filas simuladas', () => {
  it.each(['apt-B', 'apt-A'])('revalida o lembrete %s antes do envio', async appointmentId => {
    const job = workers['whatsapp-reminders']({ data: { appointmentId, businessId: A } });
    if (appointmentId === 'apt-B') {
      await expect(job).rejects.toThrow();
      untouched();
    } else {
      await job;
      expect(whatsapp.sendButtons).toHaveBeenCalledOnce();
      expect(db.appointment[0].reminderSentAt).toBeInstanceOf(Date);
    }
  });
  it.each(['confirm', 'cancel'])('confere o cliente e a barbearia na fila (%s)', async action => {
    const run = (id: string) => workers['whatsapp-messages']({ data: {
      businessId: A, clientId: client.id, messageId: 'msg-A', text: 'resposta',
      buttonResponse: { buttonId: action + '_' + id, displayText: 'resposta' },
    } });
    await run('apt-B');
    await run('other');
    expect(prisma.appointment.update).not.toHaveBeenCalled();
    await run('apt-A');
    expect(db.appointment.map(a => a.status)).toEqual([action === 'confirm' ? 'CONFIRMED' : 'CANCELLED', 'PENDING', 'PENDING']);
  });
  it('não envia mensagens com cliente de B', async () => {
    await expect(workers['whatsapp-messages']({ data: {
      businessId: A, clientId: 'client-B', messageId: 'msg-B', text: 'oi',
    } })).rejects.toThrow();
    untouched();
  });
  it('confere todas as referências no agendamento por conversa', async () => {
    const date = '2035-01-01';
    seed({ workingHours: [{ businessId: A, isActive: true, dayOfWeek: 'MONDAY', startTime: '09:00', endTime: '12:00' }] });
    for (const ids of [['client-B', 'pro-A', 'svc-A'], ['client-A', 'pro-B', 'svc-A'], ['client-A', 'pro-A', 'svc-B']]) {
      const result = await createAppointment(A, ids[0], ids[1], ids[2], date, '09:00');
      expect(result.success).toBe(false);
      untouched();
    }
    expect((await createAppointment(A, client.id, professional.id, service.id, date, '09:00')).success).toBe(true);
    expect(db.appointment.at(-1)?.businessId).toBe(A);
  });
});
