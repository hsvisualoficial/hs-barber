import jwt from 'jsonwebtoken';
import { prisma, redis, logger, env } from '../../config';
import { getSystemWhatsAppService } from '../whatsapp/whatsapp.service';
import { AppError } from '../../common/errors';
import { hashPassword, verifyPassword, generateProvisionalPassword } from '../../common/utils/password';
import { BusinessStatus } from '@prisma/client';

interface TokenPayload {
  userId: string;
  businessId: string;
  role: string;
  isProvisional?: boolean;
  managerId?: string;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

interface LoginResult {
  tokens: AuthTokens;
  user: {
    id: string;
    name: string;
    phone: string;
    email: string | null;
    role: string;
    isActive: boolean;
    business: {
      id: string;
      name: string;
      slug: string;
      type: string;
      status: string;
      whatsappConnected: boolean;
    } | null;
    isProvisional?: boolean;
  };
}

export class AuthService {
  private readonly OTP_EXPIRY_MINUTES = 5;
  private readonly OTP_COOLDOWN_SECONDS = 60;
  private readonly MAX_LOGIN_ATTEMPTS = 5;
  private readonly LOCKOUT_DURATION_MINUTES = 15;

  /**
   * Generate OTP code
   */
  private generateOTP(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Request OTP for phone number (existing flow)
   */
  async requestOTP(phone: string): Promise<{ sent: boolean; expiresIn: number }> {
    const normalizedPhone = phone.replace(/\D/g, '');

    const cooldownKey = `otp:cooldown:${normalizedPhone}`;
    const hasCooldown = await redis.get(cooldownKey);

    if (hasCooldown) {
      const ttl = await redis.ttl(cooldownKey);
      throw new AppError(`Aguarde ${ttl} segundos para solicitar novo código`, 429);
    }

    const user = await prisma.user.findFirst({
      where: { phone: normalizedPhone },
      orderBy: { id: 'asc' },
    });

    if (!user) {
      logger.info({ phone: normalizedPhone }, 'OTP requested for non-existent user');
      return { sent: true, expiresIn: this.OTP_EXPIRY_MINUTES * 60 };
    }

    // Check if business is blocked
    const business = await prisma.business.findUnique({
      where: { id: user.businessId },
      select: { status: true },
    });
    if (business?.status === BusinessStatus.BLOCKED) {
      throw new AppError('Estabelecimento bloqueado. Entre em contato com o suporte.', 403);
    }

    const otp = this.generateOTP();
    const expiresAt = new Date(Date.now() + this.OTP_EXPIRY_MINUTES * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id, businessId: user.businessId },
      data: { otpCode: otp, otpExpiresAt: expiresAt },
    });

    await redis.setex(cooldownKey, this.OTP_COOLDOWN_SECONDS, '1');

    try {
      const systemWhatsApp = getSystemWhatsAppService();
      await systemWhatsApp.sendText({
        number: normalizedPhone,
        text: `🔐 Seu código de acesso HS Barber:\n\n*${otp}*\n\nVálido por ${this.OTP_EXPIRY_MINUTES} minutos.\n\nSe você não solicitou este código, ignore esta mensagem.`,
      });
      logger.info({ phone: normalizedPhone }, 'OTP sent via system WhatsApp');
    } catch (error) {
      logger.error({ error, phone: normalizedPhone }, 'Failed to send OTP via WhatsApp');
    }

    const otpKey = `otp:user:${user.id}`;
    await redis.setex(otpKey, this.OTP_EXPIRY_MINUTES * 60, otp);

    logger.info({ phone: normalizedPhone }, 'OTP sent successfully');

    return { sent: true, expiresIn: this.OTP_EXPIRY_MINUTES * 60 };
  }

  /**
   * Verify OTP and return tokens (existing flow)
   */
  async verifyOTP(phone: string, otp: string): Promise<LoginResult> {
    const normalizedPhone = phone.replace(/\D/g, '');

    const user = await prisma.user.findFirst({
      where: { phone: normalizedPhone },
      orderBy: { id: 'asc' },
      include: {
        business: {
          select: { id: true, name: true, slug: true, type: true, status: true, whatsappConnected: true },
        },
      },
    });

    if (!user) {
      throw new AppError('Credenciais inválidas', 401);
    }

    if (user.business?.status === BusinessStatus.BLOCKED) {
      throw new AppError('Estabelecimento bloqueado. Entre em contato com o suporte.', 403);
    }

    const isValidOTP =
      user.otpCode === otp && user.otpExpiresAt && user.otpExpiresAt > new Date();

    const redisOTP = await redis.get(`otp:user:${user.id}`);
    const isValidRedisOTP = redisOTP === otp;

    if (!isValidOTP && !isValidRedisOTP) {
      const attemptsKey = `otp:attempts:${normalizedPhone}`;
      const attempts = await redis.incr(attemptsKey);
      await redis.expire(attemptsKey, 300);

      if (attempts >= 5) {
        await redis.setex(`otp:locked:${normalizedPhone}`, 900, '1');
        throw new AppError('Muitas tentativas. Tente novamente em 15 minutos.', 429);
      }

      throw new AppError('Código inválido ou expirado', 401);
    }

    await prisma.user.update({
      where: { id: user.id, businessId: user.businessId },
      data: { otpCode: null, otpExpiresAt: null, lastLoginAt: new Date() },
    });

    await redis.del(`otp:user:${user.id}`);
    await redis.del(`otp:attempts:${normalizedPhone}`);

    const tokens = this.generateTokens({
      userId: user.id,
      businessId: user.businessId,
      role: user.role,
    });

    await redis.setex(`refresh:${user.id}`, 7 * 24 * 60 * 60, tokens.refreshToken);

    logger.info({ userId: user.id }, 'User logged in successfully via OTP');

    return {
      tokens,
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        business: user.business,
      },
    };
  }

  /**
   * Login with email and password (new flow)
   */
  async loginWithPassword(email: string, password: string): Promise<LoginResult> {
    const normalizedEmail = email.toLowerCase().trim();

    const user = await prisma.user.findFirst({
      where: {
        email: { equals: normalizedEmail, mode: 'insensitive' },
        passwordHash: { not: null },
      },
      include: {
        business: {
          select: { id: true, name: true, slug: true, type: true, status: true, whatsappConnected: true },
        },
      },
    });

    if (!user || !user.isActive || !user.passwordHash || !user.passwordSalt) {
      // Don't reveal if user exists
      await this.trackFailedAttempt(normalizedEmail);
      throw new AppError('Credenciais inválidas', 401);
    }

    // Check lockout
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
      throw new AppError(`Conta bloqueada. Tente novamente em ${minutesLeft} minutos.`, 429);
    }

    // Verify password
    const isValid = await verifyPassword(password, user.passwordHash, user.passwordSalt);

    if (!isValid) {
      await this.handleFailedLogin(user);
      throw new AppError('Credenciais inválidas', 401);
    }

    if (user.business?.status === BusinessStatus.BLOCKED) {
      throw new AppError('Estabelecimento bloqueado. Entre em contato com o suporte.', 403);
    }

    // Reset failed attempts on success
    await prisma.user.update({
      where: { id: user.id, businessId: user.businessId },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    const isProvisional = user.passwordProvisional === true;

    const tokens = this.generateTokens({
      userId: user.id,
      businessId: user.businessId,
      role: user.role,
      isProvisional,
    });

    await redis.setex(`refresh:${user.id}`, 7 * 24 * 60 * 60, tokens.refreshToken);

    logger.info({ userId: user.id, isProvisional }, 'User logged in successfully with password');

    return {
      tokens,
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        business: user.business,
        isProvisional,
      },
    };
  }

  /**
   * Manager login with email and password
   */
  async managerLogin(email: string, password: string): Promise<{ tokens: AuthTokens; manager: { id: string; email: string; name: string; isProvisional: boolean } }> {
    const normalizedEmail = email.toLowerCase().trim();

    const manager = await prisma.manager.findUnique({
      where: { email: normalizedEmail },
    });

    if (!manager) {
      await this.trackFailedAttempt(`manager:${normalizedEmail}`);
      throw new AppError('Credenciais inválidas', 401);
    }

    if (!manager.isActive) {
      throw new AppError('Conta desativada', 403);
    }

    // Check lockout
    if (manager.lockedUntil && manager.lockedUntil > new Date()) {
      const minutesLeft = Math.ceil((manager.lockedUntil.getTime() - Date.now()) / 60000);
      throw new AppError(`Conta bloqueada. Tente novamente em ${minutesLeft} minutos.`, 429);
    }

    const isValid = await verifyPassword(password, manager.passwordHash, manager.passwordSalt);

    if (!isValid) {
      await this.handleManagerFailedLogin(manager);
      throw new AppError('Credenciais inválidas', 401);
    }

    // Reset failed attempts
    await prisma.manager.update({
      where: { id: manager.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });

    const isProvisional = !manager.passwordChangedAt;

    const tokens = this.generateTokens({
      userId: manager.id,
      businessId: 'manager',
      role: 'MANAGER',
      managerId: manager.id,
      isProvisional,
    });

    await redis.setex(`refresh:manager:${manager.id}`, 7 * 24 * 60 * 60, tokens.refreshToken);

    logger.info({ managerId: manager.id, isProvisional }, 'Manager logged in successfully');

    return {
      tokens,
      manager: {
        id: manager.id,
        email: manager.email,
        name: manager.name,
        isProvisional,
      },
    };
  }

  /**
   * Change password (for users with provisional password or regular change)
   */
  async changePassword(userId: string, businessId: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId, businessId },
    });

    if (!user || !user.passwordHash || !user.passwordSalt) {
      throw new AppError('Usuário não encontrado ou sem senha configurada', 404);
    }

    // If provisional, currentPassword is the provisional password
    // If not provisional, currentPassword is the current password
    const isValid = await verifyPassword(currentPassword, user.passwordHash, user.passwordSalt);

    if (!isValid) {
      throw new AppError('Senha atual incorreta', 401);
    }

    // Hash new password
    const { hash, salt } = await hashPassword(newPassword);

    // Update password and revoke all refresh tokens (end other sessions)
    await prisma.user.update({
      where: { id: userId, businessId },
      data: {
        passwordHash: hash,
        passwordSalt: salt,
        passwordProvisional: false,
        passwordChangedAt: new Date(),
      },
    });
    await redis.del(`refresh:${userId}`);

    logger.info({ userId }, 'Password changed successfully, all sessions revoked');
  }

  /**
   * Manager change password
   */
  async managerChangePassword(managerId: string, currentPassword: string, newPassword: string): Promise<void> {
    const manager = await prisma.manager.findUnique({
      where: { id: managerId },
    });

    if (!manager) {
      throw new AppError('Gestor não encontrado', 404);
    }

    const isValid = await verifyPassword(currentPassword, manager.passwordHash, manager.passwordSalt);

    if (!isValid) {
      throw new AppError('Senha atual incorreta', 401);
    }

    const { hash, salt } = await hashPassword(newPassword);

    await prisma.manager.update({
      where: { id: managerId },
      data: {
        passwordHash: hash,
        passwordSalt: salt,
        passwordChangedAt: new Date(),
      },
    });
    await redis.del(`refresh:manager:${managerId}`);

    logger.info({ managerId }, 'Manager password changed successfully, all sessions revoked');
  }

  /**
   * Set provisional password for a user (by manager)
   */
  async setProvisionalPassword(userId: string, businessId: string): Promise<string> {
    const provisionalPassword = generateProvisionalPassword();
    const { hash, salt } = await hashPassword(provisionalPassword);

    await prisma.user.update({
      where: { id: userId, businessId },
      data: {
        passwordHash: hash,
        passwordSalt: salt,
        passwordProvisional: true,
        passwordChangedAt: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    // Revoke existing sessions
    await redis.del(`refresh:${userId}`);

    logger.info({ userId }, 'Provisional password set for user');

    return provisionalPassword;
  }

  /**
   * Refresh access token
   */
  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    try {
      const payload = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as TokenPayload;

      if (!payload.userId || !payload.businessId) {
        throw new AppError('Token de atualização inválido', 401);
      }

      // Check if it's a manager token
      if (payload.managerId) {
        const storedToken = await redis.get(`refresh:manager:${payload.managerId}`);
        if (!storedToken || storedToken !== refreshToken) {
          throw new AppError('Token de atualização inválido', 401);
        }

        const manager = await prisma.manager.findUnique({
          where: { id: payload.managerId },
        });

        if (!manager || !manager.isActive) {
          throw new AppError('Gestor não encontrado ou inativo', 401);
        }

        const tokens = this.generateTokens({
          userId: manager.id,
          businessId: 'manager',
          role: 'MANAGER',
          managerId: manager.id,
          isProvisional: !manager.passwordChangedAt,
        });

        await redis.setex(`refresh:manager:${manager.id}`, 7 * 24 * 60 * 60, tokens.refreshToken);

        return tokens;
      }

      // Regular user token
      const storedToken = await redis.get(`refresh:${payload.userId}`);
      if (!storedToken || storedToken !== refreshToken) {
        throw new AppError('Token de atualização inválido', 401);
      }

      const user = await prisma.user.findUnique({
        where: { id: payload.userId, businessId: payload.businessId },
        include: { business: { select: { status: true } } },
      });

      if (!user || !user.isActive) {
        throw new AppError('Usuário não encontrado ou inativo', 401);
      }

      if (user.business?.status === BusinessStatus.BLOCKED) {
        throw new AppError('Estabelecimento bloqueado', 403);
      }

      const tokens = this.generateTokens({
        userId: user.id,
        businessId: user.businessId,
        role: user.role,
        isProvisional: user.passwordProvisional,
      });

      await redis.setex(`refresh:${user.id}`, 7 * 24 * 60 * 60, tokens.refreshToken);

      return tokens;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError('Token expirado', 401);
      }
      if (error instanceof jwt.JsonWebTokenError) {
        throw new AppError('Token inválido', 401);
      }
      throw error;
    }
  }

  /**
   * Logout user
   */
  async logout(userId: string): Promise<void> {
    await redis.del(`refresh:${userId}`);
    logger.info({ userId }, 'User logged out');
  }

  /**
   * Logout manager
   */
  async managerLogout(managerId: string): Promise<void> {
    await redis.del(`refresh:manager:${managerId}`);
    logger.info({ managerId }, 'Manager logged out');
  }

  /**
   * Validate access token
   */
  validateToken(token: string): TokenPayload {
    try {
      return jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new AppError('Token expirado', 401);
      }
      throw new AppError('Token inválido', 401);
    }
  }

  /**
   * Generate access and refresh tokens
   */
  private generateTokens(payload: TokenPayload): AuthTokens {
    const accessToken = jwt.sign(payload, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });

    const refreshToken = jwt.sign(payload, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    });

    const expiresIn = this.parseExpiryToSeconds(env.JWT_EXPIRES_IN);

    return { accessToken, refreshToken, expiresIn };
  }

  /**
   * Parse JWT expiry string to seconds
   */
  private parseExpiryToSeconds(expiry: string): number {
    const match = expiry.match(/^(\d+)([smhd])$/);
    if (!match) return 3600;

    const [, value, unit] = match;
    const num = parseInt(value, 10);

    switch (unit) {
      case 's':
        return num;
      case 'm':
        return num * 60;
      case 'h':
        return num * 3600;
      case 'd':
        return num * 86400;
      default:
        return 3600;
    }
  }

  /**
   * Track failed login attempt for email (rate limiting)
   */
  private async trackFailedAttempt(key: string): Promise<void> {
    const attemptsKey = `login:attempts:${key}`;
    await redis.incr(attemptsKey);
    await redis.expire(attemptsKey, 900); // 15 minutes
  }

  /**
   * Handle failed login for user
   */
  private async handleFailedLogin(user: { id: string; businessId: string; failedLoginAttempts: number }): Promise<void> {
    const newAttempts = user.failedLoginAttempts + 1;
    const updates: Record<string, unknown> = { failedLoginAttempts: newAttempts };

    if (newAttempts >= this.MAX_LOGIN_ATTEMPTS) {
      updates.lockedUntil = new Date(Date.now() + this.LOCKOUT_DURATION_MINUTES * 60 * 1000);
    }

    await prisma.user.update({
      where: { id: user.id, businessId: user.businessId },
      data: updates,
    });

    // Revoke all sessions on lockout
    if (newAttempts >= this.MAX_LOGIN_ATTEMPTS) {
      await redis.del(`refresh:${user.id}`);
      logger.warn({ userId: user.id }, 'User account locked due to failed attempts');
    }
  }

  /**
   * Handle failed login for manager
   */
  private async handleManagerFailedLogin(manager: { id: string; failedLoginAttempts: number }): Promise<void> {
    const newAttempts = manager.failedLoginAttempts + 1;
    const updates: Record<string, unknown> = { failedLoginAttempts: newAttempts };

    if (newAttempts >= this.MAX_LOGIN_ATTEMPTS) {
      updates.lockedUntil = new Date(Date.now() + this.LOCKOUT_DURATION_MINUTES * 60 * 1000);
    }

    await prisma.manager.update({
      where: { id: manager.id },
      data: updates,
    });

    if (newAttempts >= this.MAX_LOGIN_ATTEMPTS) {
      await redis.del(`refresh:manager:${manager.id}`);
      logger.warn({ managerId: manager.id }, 'Manager account locked due to failed attempts');
    }
  }
}

export const authService = new AuthService();