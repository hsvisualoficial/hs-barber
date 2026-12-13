import { RequestHandler, Router } from 'express';
import { env } from '../../config';
import { AppError } from '../../common/errors';
import { whatsappController } from './whatsapp.controller';
import { authMiddleware } from '../../common/middleware/auth.middleware';
import { authenticateWebhook } from './whatsapp.webhook';

const router: Router = Router();

// System API key middleware
const systemApiKeyMiddleware: RequestHandler = (req, _res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (!apiKey || apiKey !== env.EVOLUTION_API_KEY) {
    throw new AppError('API key inválida', 401);
  }
  next();
};

router.post('/webhook', authenticateWebhook, (req, res, next) => whatsappController.handleWebhook(req, res, next));

// System endpoints - require API key, not JWT
router.post('/system/setup', systemApiKeyMiddleware, (req, res, next) => whatsappController.setupSystemInstance(req, res, next));
router.get('/system/status', systemApiKeyMiddleware, (req, res, next) => whatsappController.getSystemStatus(req, res, next));
router.get('/system/qrcode', systemApiKeyMiddleware, (req, res, next) => whatsappController.getSystemQRCode(req, res, next));

// Protected endpoints
router.use(authMiddleware);

// Connect WhatsApp instance
router.post('/connect', (req, res, next) => whatsappController.connectInstance(req, res, next));

// Get connection status
router.get('/status/:businessId', (req, res, next) => whatsappController.getStatus(req, res, next));

// Get QR code
router.get('/qrcode/:businessId', (req, res, next) => whatsappController.getQRCode(req, res, next));

// Send message
router.post('/send', (req, res, next) => whatsappController.sendMessage(req, res, next));

// Disconnect
router.post('/disconnect/:businessId', (req, res, next) => whatsappController.disconnect(req, res, next));

export { router as whatsappRoutes };
