/**
 * Agendamento feito pelo próprio cliente, sem senha.
 * Só mostra o que é público e usa as mesmas regras de horário da agenda.
 */
import { AppointmentStatus, Prisma } from '@prisma/client';
import { prisma } from '../../config';
import { AppError } from '../../common/errors';
import { WALKIN_PHONE } from '../../common/walkin';
import { agendaService } from '../agenda/agenda.service';
import { at, dateOf, timeOf, weekday } from '../agenda/agenda.time';
import { confirmUrl } from '../messages/link';
import { notifyTeam } from '../messages/notify';
import { FROM_LINK, isClosed, linkConfig } from './config';

/** Horários futuros que um mesmo WhatsApp pode ter. */
const PER_PHONE = 2;
/** Trava contra quem tente lotar a agenda trocando de número. */
const PER_HOUR = 30;
const OPEN: AppointmentStatus[] = ['PENDING', 'CONFIRMED'];

export interface BookingInput {
  services: string[];
  professional: string;
  date: string;
  time: string;
  name: string;
  phone: string;
  notes?: string;
}

const first = (name: string) => name.trim().split(/\s+/)[0];
const plusDays = (date: string, n: number) => dateOf(new Date(at(date, '12:00').getTime() + n * 86400_000));

async function open(slug: string) {
  const business = await prisma.business.findUnique({
    where: { slug },
    include: { logo: { select: { data: true } } },
  });
  const config = linkConfig(business?.settings);
  if (!business || isClosed(business.status) || !config.ativo) {
    throw new AppError('Este link não está disponível. Fale com o estabelecimento.', 404);
  }
  return { business, config };
}

/** Quem atende e o que faz. Serviço sem ninguém marcado é feito por qualquer um. */
async function catalog(businessId: string) {
  const [services, members] = await Promise.all([
    prisma.service.findMany({
      where: { businessId, isActive: true },
      orderBy: { name: 'asc' },
      select: {
        id: true, name: true, duration: true, price: true,
        photo: { select: { data: true } },
        professionals: { select: { professionalId: true } },
      },
    }),
    prisma.user.findMany({
      where: { businessId, isActive: true, role: { in: ['OWNER', 'ADMIN', 'PROFESSIONAL'] } },
      orderBy: { name: 'asc' },
      select: { id: true, name: true, photo: { select: { data: true } } },
    }),
  ]);
  const does = (serviceId: string, userId: string) => {
    const links = services.find((s) => s.id === serviceId)!.professionals;
    return !links.length || links.some((l) => l.professionalId === userId);
  };
  // Quem não faz nenhum serviço não aparece para o cliente.
  const team = members.filter((m) => services.some((s) => does(s.id, m.id)));
  return { services, team, does };
}

function choose(data: Awaited<ReturnType<typeof catalog>>, ids: string[], professional: string) {
  const chosen = [...new Set(ids)].map((id) => data.services.find((s) => s.id === id));
  if (!chosen.length || chosen.some((s) => !s)) throw new AppError('Escolha o serviço de novo', 400);
  const able = data.team.filter((m) => chosen.every((s) => data.does(s!.id, m.id)));
  const people = professional === 'any' ? able : able.filter((m) => m.id === professional);
  if (!people.length) throw new AppError('Ninguém faz essa combinação. Escolha outro serviço ou profissional.', 400);
  return {
    ids: chosen.map((s) => s!.id),
    duration: chosen.reduce((t, s) => t + s!.duration, 0),
    price: chosen.reduce((t, s) => t + Number(s!.price), 0),
    names: chosen.map((s) => s!.name),
    people,
  };
}

/** Horários livres por profissional, já com a antecedência e o limite de dias. */
async function freeTimes(
  businessId: string,
  config: ReturnType<typeof linkConfig>,
  date: string,
  people: { id: string }[],
  duration: number,
  now = new Date()
) {
  const today = dateOf(now);
  if (date < today || date > plusDays(today, config.dias)) return new Map<string, string[]>();
  const earliest = now.getTime() + config.antecedencia * 3600_000;
  const lists = await Promise.all(
    people.map(async (p) => {
      const free = await agendaService.free(businessId, { date, professionalId: p.id, duration });
      return [p.id, free.filter((t) => at(date, t).getTime() >= earliest)] as const;
    })
  );
  return new Map<string, string[]>(lists);
}

export async function page(slug: string) {
  const { business, config } = await open(slug);
  const [data, hours] = await Promise.all([catalog(business.id), agendaService.getHours(business.id)]);
  const today = dateOf(new Date());
  return {
    business: {
      name: business.name,
      address: [business.address, business.city].filter(Boolean).join(' · '),
      logo: business.logo?.data ?? null,
      // Sem WhatsApp conectado a página não promete mensagem.
      whatsapp: !!business.whatsappConnectedAt,
    },
    services: data.services.map((s) => ({
      id: s.id, name: s.name, duration: s.duration, price: Number(s.price), photo: s.photo?.data ?? null,
    })),
    professionals: data.team.map((m) => ({
      id: m.id,
      name: first(m.name),
      photo: m.photo?.data ?? null,
      services: data.services.filter((s) => data.does(s.id, m.id)).map((s) => s.id),
    })),
    days: Array.from({ length: config.dias + 1 }, (_, i) => {
      const date = plusDays(today, i);
      return { date, open: hours.week.find((d) => d.day === weekday(date))!.open };
    }),
  };
}

export async function slots(slug: string, q: { date: string; services: string[]; professional: string }) {
  const { business, config } = await open(slug);
  const picked = choose(await catalog(business.id), q.services, q.professional);
  const free = await freeTimes(business.id, config, q.date, picked.people, picked.duration);
  return [...new Set([...free.values()].flat())].sort();
}

/** Um pedido por vez para cada número, para o limite valer também em toques repetidos. */
const busy = new Set<string>();

export async function book(slug: string, input: BookingInput) {
  const { business, config } = await open(slug);
  const businessId = business.id;
  const data = await catalog(businessId);
  const picked = choose(data, input.services, input.professional);
  const digits = input.phone.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '');
  if (digits.length < 10 || digits.length > 11) throw new AppError('Confira o WhatsApp: DDD e número', 400);

  const key = `${businessId}:${digits}`;
  if (busy.has(key)) throw new AppError('Seu pedido já está sendo enviado. Aguarde um instante.', 429);
  busy.add(key);
  try {
    const lastHour = await prisma.appointment.count({
      where: { businessId, notes: { startsWith: FROM_LINK }, createdAt: { gt: new Date(Date.now() - 3600_000) } },
    });
    if (lastHour >= PER_HOUR) throw new AppError('Muitos pedidos agora. Tente de novo daqui a pouco.', 429);

    const existing = await prisma.client.findFirst({
      where: { businessId, phone: { in: [digits, `55${digits}`] } },
      select: { id: true, blocked: true },
    });
    // O cliente não fica sabendo que foi bloqueado.
    if (existing?.blocked) throw new AppError('Não foi possível marcar por aqui. Fale com o estabelecimento.', 409);
    if (existing) {
      const future = await prisma.appointment.count({
        where: { businessId, clientId: existing.id, status: { in: OPEN }, startTime: { gt: new Date() } },
      });
      if (future >= PER_PHONE) {
        throw new AppError(`Este número já tem ${PER_PHONE} horários marcados. Para marcar outro, fale com o estabelecimento.`, 409);
      }
    }

    const free = await freeTimes(businessId, config, input.date, picked.people, picked.duration);
    const able = picked.people.filter((p) => free.get(p.id)?.includes(input.time));
    const taken = new AppError('Esse horário acabou de ser ocupado. Escolha outro.', 409);
    if (!able.length) throw taken;

    // "Qualquer um": começa por quem está com o dia mais folgado.
    const from = at(input.date, '00:00');
    const load = await prisma.appointment.groupBy({
      by: ['professionalId'],
      where: {
        businessId,
        professionalId: { in: able.map((p) => p.id) },
        status: { in: OPEN },
        startTime: { gte: from, lt: new Date(from.getTime() + 86400_000) },
      },
      _count: { _all: true },
    });
    const count = (id: string) => load.find((l) => l.professionalId === id)?._count._all ?? 0;
    able.sort((a, b) => count(a.id) - count(b.id));

    // Cliente novo é cadastrado; o nome de quem já existe não é trocado por aqui.
    const clientId = existing?.id ?? (await newClient(businessId, input.name, digits));
    const notes = input.notes ? `${FROM_LINK}: ${input.notes}` : FROM_LINK;

    let id = '';
    let person = able[0];
    for (person of able) {
      try {
        ({ id } = await agendaService.create(businessId, {
          clientId, professionalId: person.id, serviceIds: picked.ids, date: input.date, time: input.time, notes,
        }));
        break;
      } catch (error) {
        if (!(error instanceof AppError) || error.statusCode !== 409) throw error;
      }
    }
    if (!id) throw taken;
    await notifyTeam(businessId, id, 'new');

    const start = at(input.date, input.time);
    const link = confirmUrl(id, start);
    return {
      services: picked.names,
      professional: { name: first(person.name), photo: person.photo?.data ?? null },
      date: dateOf(start),
      time: timeOf(start),
      price: picked.price,
      // Só o caminho: o cliente já está no site.
      manage: link ? new URL(link).pathname : null,
    };
  } finally {
    busy.delete(key);
  }
}

async function newClient(businessId: string, name: string, phone: string) {
  if (phone === WALKIN_PHONE) throw new AppError('Confira o WhatsApp: DDD e número', 400);
  try {
    const created = await prisma.client.create({ data: { businessId, name, phone }, select: { id: true } });
    return created.id;
  } catch (error) {
    if ((error as Prisma.PrismaClientKnownRequestError).code !== 'P2002') throw error;
    const found = await prisma.client.findFirstOrThrow({ where: { businessId, phone }, select: { id: true } });
    return found.id;
  }
}
