import { prisma, logger, env } from '../config';
import { hashPassword } from '../common/utils/password';

/**
 * Initialize the first manager from environment variables
 * Runs on server startup in production
 */
export async function initManager(): Promise<void> {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    logger.info('ADMIN_EMAIL/ADMIN_PASSWORD not set, skipping manager initialization');
    return;
  }

  if (process.env.NODE_ENV !== 'production') {
    logger.info('Skipping manager initialization in non-production environment');
    return;
  }

  const normalizedEmail = env.ADMIN_EMAIL.toLowerCase().trim();

  // Check if manager already exists
  const existingManager = await prisma.manager.findUnique({
    where: { email: normalizedEmail },
  });

  if (existingManager) {
    logger.info({ email: normalizedEmail }, 'Manager already exists, skipping initialization');
    return;
  }

  // Hash the initial password
  const { hash, salt } = await hashPassword(env.ADMIN_PASSWORD);

  // Create the first manager
  await prisma.manager.create({
    data: {
      email: normalizedEmail,
      name: 'Administrador',
      passwordHash: hash,
      passwordSalt: salt,
      // passwordChangedAt is null, so isProvisional will be true
      isActive: true,
    },
  });

  logger.warn(
    { email: normalizedEmail },
    '⚠️ First manager created from ADMIN_EMAIL/ADMIN_PASSWORD. ' +
    'IMPORTANT: Change the password on first login! ' +
    'The initial password is provisional and must be changed.'
  );
}