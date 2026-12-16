import { describe, expect, it } from 'vitest';
import '../../test/tenant';
import { dueFor, keyOf, daytime } from './planner';
import { render, DEFAULTS, KINDS, Template, Kind } from './templates';
import { idOfToken, tokenFor, tokenMatches } from './link';
import { staffMayCall } from '../../common/staff';

const templates = Object.fromEntries(
  KINDS.map((k) => [k, { kind: k, name: DEFAULTS[k].name, active: DEFAULTS[k].active, offsetMinutes: DEFAULTS[k].offset, activeSince: null, content: DEFAULTS[k].content }])
) as Record<Kind, Template>;

const now = new Date('2035-03-10T12:00:00Z');
const hours = (h: number) => new Date(now.getTime() + h * 3600_000);
const appointment = (startIn: number, createdIn = 0, status = 'PENDING') => ({
  id: 'a1', clientId: 'c1', status, startTime: hours(startIn), createdAt: hours(createdIn),
});
const kinds = (a: ReturnType<typeof appointment>, connected = hours(-100)) =>
  dueFor(a, templates, connected, now).map((d) => d.kind);

describe('Retorno do cliente (mensagem)', () => {
  it('vem desligado, sem horário de antecedência, e usa nome, serviço e link para marcar', () => {
    expect(DEFAULTS.return.active).toBe(false);
    expect(DEFAULTS.return.offsets).toEqual([]);
    const text = render(DEFAULTS.return.content, { nome: 'Rafael', servico: 'Corte', agendar: 'é só tocar aqui:\n\nhttps://x/agendar/a', empresa: 'Barbearia' });
    expect(text).toContain('Rafael');
    expect(text).toContain('*Corte*');
    expect(text).toContain('https://x/agendar/a');
  });
  it('não é aviso à equipe: não entra no planejamento de horários', () => {
    const due = dueFor(appointment(72), templates, hours(-100), now).map((d) => d.kind);
    expect(due).not.toContain('return');
  });
});

describe('Aniversário e pós-atendimento', () => {
  it('aniversário leva o link para marcar', () => {
    expect(DEFAULTS.birthday.content).toContain('{agendar}');
    const text = render(DEFAULTS.birthday.content, { nome: 'Rafael', empresa: 'Barbearia', agendar: 'é só chamar aqui.' });
    expect(text).toContain('é só chamar aqui.');
  });
  it('pós-atendimento vem desligado, com 3 opções de espera e 3h como padrão', () => {
    expect(DEFAULTS.thanks.active).toBe(false);
    expect(DEFAULTS.thanks.offsets).toEqual([60, 180, 1440]);
    expect(DEFAULTS.thanks.offset).toBe(180);
  });
  it('agradecimento não sai de madrugada nem à noite: vai para as 9h', () => {
    expect(daytime(new Date('2035-03-10T15:00:00Z')).toISOString()).toBe('2035-03-10T15:00:00.000Z');
    expect(daytime(new Date('2035-03-11T01:30:00Z')).toISOString()).toBe('2035-03-11T12:00:00.000Z');
    expect(daytime(new Date('2035-03-10T08:00:00Z')).toISOString()).toBe('2035-03-10T12:00:00.000Z');
  });
});

describe('Mensagens do WhatsApp', () => {
  it('programa reserva, confirmação e lembrete de um horário marcado com folga', () => {
    const due = dueFor(appointment(72), templates, hours(-100), now);
    expect(due.map((d) => d.kind)).toEqual(['booking', 'confirm', 'reminder']);
    expect(due[1].scheduledFor).toEqual(hours(48));
    expect(due[2].scheduledFor).toEqual(hours(70));
  });

  it('não repete aviso para quem marcou em cima da hora', () => {
    expect(kinds(appointment(1.5))).toEqual(['booking']);
    expect(kinds(appointment(5))).toEqual(['booking', 'reminder']);
  });

  it('ao conectar, não avisa reservas antigas', () => {
    expect(kinds(appointment(72, -5), now)).toEqual(['confirm', 'reminder']);
  });

  it('não pede confirmação de quem já confirmou, nem avisa horário que passou', () => {
    expect(kinds(appointment(72, -5, 'CONFIRMED'))).toEqual(['reminder']);
    expect(kinds(appointment(-1, -5))).toEqual([]);
  });

  it('muda a chave quando o horário é remarcado', () => {
    expect(keyOf('reminder', 'a1', hours(1))).not.toBe(keyOf('reminder', 'a1', hours(2)));
  });

  it('troca os campos e não deixa chave sobrando', () => {
    expect(render('Oi, {nome}! {hora} {link}', { nome: 'Ana', hora: '10:00' })).toBe('Oi, Ana! 10:00 ');
  });

  it('o link vale só para o horário enviado', () => {
    const token = tokenFor('a1', hours(1));
    expect(idOfToken(token)).toBe('a1');
    expect(tokenMatches(token, 'a1', hours(1))).toBe(true);
    expect(tokenMatches(token, 'a1', hours(2))).toBe(false);
    expect(tokenMatches(token, 'a2', hours(1))).toBe(false);
    expect(idOfToken('qualquer coisa')).toBeUndefined();
  });

  it('colaborador não entra nas mensagens', () => {
    expect(staffMayCall('GET', '/api/messages/outbox')).toBe(false);
    expect(staffMayCall('POST', '/api/messages/connection/qrcode')).toBe(false);
  });
});
