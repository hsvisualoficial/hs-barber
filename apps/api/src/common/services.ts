import { prisma } from '../config';

/** "Corte + Barba": o serviço principal e os que vieram junto no mesmo horário. */
export async function serviceNames(businessId: string, main: string, extra?: string[]): Promise<string> {
  if (!extra?.length) return main;
  const rows = await prisma.service.findMany({ where: { businessId, id: { in: extra } }, select: { id: true, name: true } });
  return [main, ...extra.map((id) => rows.find((r) => r.id === id)?.name).filter(Boolean)].join(' + ');
}
