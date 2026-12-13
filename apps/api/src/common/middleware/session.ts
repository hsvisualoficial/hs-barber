import { prisma, redis } from '../../config';

/** Sessão aberta e situação atual do usuário. Devolve null quando o acesso foi encerrado. */
export async function loadSession(userId: string, businessId: string) {
  if (!(await redis.get(`refresh:${userId}`))) return null;
  return prisma.user.findUnique({
    where: { id: userId, businessId },
    include: { business: { select: { status: true } } },
  });
}
