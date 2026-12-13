import { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authService } from './auth.service';
import { prisma } from '../../config';

// Validation schemas
const requestOTPSchema = z.object({
  phone: z.string().min(10).max(15),
});

const verifyOTPSchema = z.object({
  phone: z.string().min(10).max(15),
  otp: z.string().length(6),
});

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1),
});

const loginWithPasswordSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

const managerLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const managerChangePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(128),
});

export class AuthController {
  /**
   * Request OTP for login (existing)
   */
  async requestOTP(req: Request, res: Response, next: NextFunction) {
    try {
      const { phone } = requestOTPSchema.parse(req.body);

      const result = await authService.requestOTP(phone);

      res.json({
        success: true,
        data: {
          message: 'Código enviado para seu WhatsApp',
          expiresIn: result.expiresIn,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Verify OTP and login (existing)
   */
  async verifyOTP(req: Request, res: Response, next: NextFunction) {
    try {
      const { phone, otp } = verifyOTPSchema.parse(req.body);

      const { tokens, user } = await authService.verifyOTP(phone, otp);

      res.json({
        success: true,
        data: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: tokens.expiresIn,
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email,
            role: user.role,
            isProvisional: user.isProvisional,
          },
          business: user.business,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Login with email and password (new)
   */
  async loginWithPassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = loginWithPasswordSchema.parse(req.body);

      const { tokens, user } = await authService.loginWithPassword(email, password);

      res.json({
        success: true,
        data: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: tokens.expiresIn,
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email,
            role: user.role,
            isProvisional: user.isProvisional,
          },
          business: user.business,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Change password (for users)
   */
  async changePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId, businessId } = req.user!;
      const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

      await authService.changePassword(userId, businessId, currentPassword, newPassword);

      res.json({
        success: true,
        message: 'Senha alterada com sucesso. Faça login novamente.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Refresh access token
   */
  async refreshToken(req: Request, res: Response, next: NextFunction) {
    try {
      const { refreshToken } = refreshTokenSchema.parse(req.body);

      const tokens = await authService.refreshToken(refreshToken);

      res.json({
        success: true,
        data: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: tokens.expiresIn,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Logout
   */
  async logout(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = req.user?.userId;
      if (userId) {
        await authService.logout(userId);
      }

      res.json({
        success: true,
        message: 'Logout realizado com sucesso',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get current user info
   */
  async me(req: Request, res: Response, next: NextFunction) {
    try {
      const { userId, businessId } = req.user!;

      const user = await prisma.user.findUnique({
        where: { id: userId, businessId },
        include: {
          business: {
            select: {
              id: true,
              name: true,
              slug: true,
              type: true,
              status: true,
              whatsappConnected: true,
              settings: true,
            },
          },
        },
      });

      if (!user) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Usuário não encontrado' },
        });
      }

      res.json({
        success: true,
        data: {
          user: {
            id: user.id,
            name: user.name,
            phone: user.phone,
            email: user.email,
            role: user.role,
            isActive: user.isActive,
            lastLoginAt: user.lastLoginAt,
            passwordProvisional: user.passwordProvisional,
            passwordChangedAt: user.passwordChangedAt,
          },
          business: user.business,
        },
      });
    } catch (error) {
      next(error);
    }
  }

  // ============================================
  // Manager routes
  // ============================================

  /**
   * Manager login
   */
  async managerLogin(req: Request, res: Response, next: NextFunction) {
    try {
      const { email, password } = managerLoginSchema.parse(req.body);

      const { tokens, manager } = await authService.managerLogin(email, password);

      res.json({
        success: true,
        data: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
          expiresIn: tokens.expiresIn,
          manager: {
            id: manager.id,
            email: manager.email,
            name: manager.name,
            isProvisional: manager.isProvisional,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Manager change password
   */
  async managerChangePassword(req: Request, res: Response, next: NextFunction) {
    try {
      const { managerId } = req.manager!;
      const { currentPassword, newPassword } = managerChangePasswordSchema.parse(req.body);

      await authService.managerChangePassword(managerId, currentPassword, newPassword);

      res.json({
        success: true,
        message: 'Senha alterada com sucesso. Faça login novamente.',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Manager logout
   */
  async managerLogout(req: Request, res: Response, next: NextFunction) {
    try {
      const { managerId } = req.manager!;
      await authService.managerLogout(managerId);

      res.json({
        success: true,
        message: 'Logout realizado com sucesso',
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Get current manager info
   */
  async managerMe(req: Request, res: Response, next: NextFunction) {
    try {
      const { managerId } = req.manager!;

      const manager = await prisma.manager.findUnique({
        where: { id: managerId },
        select: {
          id: true,
          email: true,
          name: true,
          isActive: true,
          lastLoginAt: true,
          passwordChangedAt: true,
          createdAt: true,
        },
      });

      if (!manager) {
        return res.status(404).json({
          success: false,
          error: { code: 'NOT_FOUND', message: 'Gestor não encontrado' },
        });
      }

      res.json({
        success: true,
        data: {
          manager: {
            ...manager,
            isProvisional: !manager.passwordChangedAt,
          },
        },
      });
    } catch (error) {
      next(error);
    }
  }
}

export const authController = new AuthController();
