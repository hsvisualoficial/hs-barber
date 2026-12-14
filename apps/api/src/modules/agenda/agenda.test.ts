import { beforeEach, describe, expect, it } from 'vitest';
import { A, B, db, queued, request, seed } from '../../test/tenant';

const client = { id: 'cclient001', businessId: A, name: 'Bruno', phone: '11911111111', totalAppointments: 0 };
const pro = { id: 'cprofessional001', businessId: A, name: 'Rafael', role: 'PROFESSIONAL', isActive: true };
const cut = { id: 'cservice001', businessId: A, name: 'Corte', duration: 30, price: 45, isActive: true };
const brow = { id: 'cservice002', businessId: A, name: 'Sobrancelha', duration: 15, price: 20, isActive: true };
const foreign = { id: 'cservice999', businessId: B, name: 'De outro', duration: 30, price: 10, isActive: true };
const day = '2035-03-12'; // segunda-feira

const booking = {
  clientId: client.id, professionalId: pro.id, serviceIds: [cut.id, brow.id], date: day, time: '10:00',
};
const stored = (over: Record<string, unknown> = {}) => ({
  id: 'cappointment001', businessId: A, clientId: client.id, professionalId: pro.id, serviceId: cut.id,
  extraServiceIds: [] as string[], client, professional: pro, service: cut, status: 'CONFIRMED',
  startTime: new Date('2035-03-12T13:00:00Z'), endTime: new Date('2035-03-12T13:30:00Z'), ...over,
});

describe('Agenda', () => {
  beforeEach(() => {
    seed({ client: [client], user: [pro], service: [cut, brow, foreign], appointment: [], timeBlock: [], workingHours: [] });
  });

  it('marca vários serviços no horário de Brasília, soma tempo e valor e não envia mensagem', async () => {
    const res = await request('POST', '/api/agenda/appointments', booking);
    expect(res.status).toBe(201);
    expect(db.appointment[0]).toMatchObject({
      businessId: A, serviceId: cut.id, extraServiceIds: [brow.id], price: '65', status: 'PENDING',
      startTime: new Date('2035-03-12T13:00:00Z'), endTime: new Date('2035-03-12T13:45:00Z'),
    });
    expect(queued).not.toHaveBeenCalled();
  });

  it('recusa horário ocupado, almoço, bloqueio, domingo e fora do expediente', async () => {
    db.appointment.push(stored());
    db.timeBlock.push({ id: 'b1', businessId: A, professionalId: null, date: '2035-03-05', startTime: '15:00', endTime: '16:00', reason: 'Reunião', weekly: true });
    const tentar = async (over: object) => (await request('POST', '/api/agenda/appointments', { ...booking, ...over })).status;
    expect(await tentar({ time: '10:00' })).toBe(409);
    expect(await tentar({ time: '09:30' })).toBe(409); // 45 minutos invadem o das 10h
    expect(await tentar({ time: '12:30' })).toBe(409);
    expect(await tentar({ time: '15:30' })).toBe(409); // bloqueio semanal
    expect(await tentar({ time: '17:45' })).toBe(409);
    expect(await tentar({ date: '2035-03-11', time: '10:30' })).toBe(409); // domingo
    expect(db.appointment).toHaveLength(1);
  });

  it('mostra os horários livres sem os ocupados e o almoço', async () => {
    db.appointment.push(stored());
    const res = await request('GET', `/api/agenda/free?date=${day}&professionalId=${pro.id}&duration=60`);
    expect(res.body.data).toContain('09:00');
    expect(res.body.data).toContain('10:30');
    expect(res.body.data).toContain('17:00');
    for (const busy of ['09:30', '10:00', '11:30', '12:00', '17:30']) expect(res.body.data).not.toContain(busy);
  });

  it('cria um único cliente avulso e guarda o nome no horário', async () => {
    const walkIn = { ...booking, clientId: null, walkInName: 'João da esquina', serviceIds: [cut.id] };
    expect((await request('POST', '/api/agenda/appointments', walkIn)).status).toBe(201);
    expect((await request('POST', '/api/agenda/appointments', { ...walkIn, time: '11:00' })).status).toBe(201);
    expect(db.client.filter((c) => c.phone === 'avulso')).toHaveLength(1);
    expect(db.appointment.map((a) => a.walkInName)).toEqual(['João da esquina', 'João da esquina']);
  });

  it('não usa serviço, horário nem bloqueio de outro estabelecimento', async () => {
    db.appointment.push(stored({ id: 'cappointment999', businessId: B, client: { ...client, businessId: B } }));
    db.timeBlock.push({ id: 'cblock999', businessId: B, date: day, startTime: '09:00', endTime: '18:00', reason: 'x', weekly: false });
    expect((await request('POST', '/api/agenda/appointments', { ...booking, serviceIds: [foreign.id] })).status).toBe(404);
    expect((await request('POST', '/api/agenda/appointments/cappointment999/status', { status: 'CANCELLED' })).status).toBe(404);
    expect((await request('DELETE', '/api/agenda/blocks/cblock999')).status).toBe(404);
    expect((await request('POST', '/api/agenda/appointments', booking)).status).toBe(201);
  });

  it('concluir conta a visita; horário encerrado só muda depois de reaberto', async () => {
    db.appointment.push(stored({ price: 65 }));
    const url = '/api/agenda/appointments/cappointment001';
    expect((await request('POST', url + '/status', { status: 'COMPLETED' })).status).toBe(200);
    expect(db.client[0]).toMatchObject({ totalAppointments: 1, totalSpent: '65' });
    expect((await request('PUT', url, { time: '14:00' })).status).toBe(409);
    expect((await request('POST', url + '/status', { status: 'CANCELLED' })).status).toBe(409);
    expect((await request('POST', url + '/status', { status: 'CONFIRMED' })).status).toBe(200);
    expect(db.client[0].totalAppointments).toBe(0);
  });

  it('salva horários diferentes por dia e a agenda respeita cada um', async () => {
    const week = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY'].map((d) => ({
      day: d, open: d !== 'SUNDAY', startTime: '10:00', endTime: d === 'SATURDAY' ? '14:00' : '19:00',
    }));
    const hours = { week, breakStart: '13:00', breakEnd: '14:00' };
    const res = await request('PUT', '/api/agenda/hours', hours);
    expect(res.body.data).toEqual({ ...hours, saved: true });
    expect(db.workingHours).toHaveLength(14);
    expect((await request('GET', '/api/agenda?date=2035-03-17')).body.data.hours).toMatchObject({ open: true, endTime: '14:00' });
    expect((await request('GET', '/api/agenda?date=2035-03-18')).body.data.hours.open).toBe(false);
    expect((await request('PUT', '/api/agenda/hours', { ...hours, breakEnd: '12:00' })).status).toBe(400);
    const fechado = week.map((d) => ({ ...d, open: false }));
    expect((await request('PUT', '/api/agenda/hours', { ...hours, week: fechado })).status).toBe(400);
  });

  it('não marca nem remarca cliente bloqueado, mas deixa anotar e cancelar', async () => {
    db.client[0] = { ...client, blocked: true, blockReason: 'Faltou 3 vezes' };
    const res = await request('POST', '/api/agenda/appointments', booking);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('Faltou 3 vezes');
    db.appointment.push(stored());
    const id = 'cappointment001';
    expect((await request('PUT', `/api/agenda/appointments/${id}`, { time: '15:00' })).status).toBe(409);
    expect((await request('PUT', `/api/agenda/appointments/${id}`, { notes: 'ligar antes' })).status).toBe(200);
    expect((await request('POST', `/api/agenda/appointments/${id}/status`, { status: 'CANCELLED' })).status).toBe(200);
    expect(db.appointment).toHaveLength(1);
  });
});
