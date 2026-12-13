import { Router } from 'express';
import { authController } from './auth.controller';
import { authMiddleware } from '../../common/middleware/auth.middleware';
import { managerAuthMiddleware } from '../../common/middleware/manager-auth.middleware';

const router: Router = Router();

// Public routes
router.post('/otp/request', (req, res, next) => authController.requestOTP(req, res, next));
router.post('/otp/verify', (req, res, next) => authController.verifyOTP(req, res, next));
router.post('/login', (req, res, next) => authController.loginWithPassword(req, res, next));
router.post('/refresh', (req, res, next) => authController.refreshToken(req, res, next));

// Protected routes (user)
router.post('/logout', authMiddleware, (req, res, next) => authController.logout(req, res, next));
router.get('/me', authMiddleware, (req, res, next) => authController.me(req, res, next));
router.post('/change-password', authMiddleware, (req, res, next) => authController.changePassword(req, res, next));

// Manager routes
router.post('/manager/login', (req, res, next) => authController.managerLogin(req, res, next));
router.post('/manager/logout', managerAuthMiddleware, (req, res, next) => authController.managerLogout(req, res, next));
router.get('/manager/me', managerAuthMiddleware, (req, res, next) => authController.managerMe(req, res, next));
router.post('/manager/change-password', managerAuthMiddleware, (req, res, next) => authController.managerChangePassword(req, res, next));

export { router as authRoutes };
