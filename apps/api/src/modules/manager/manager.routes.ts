import { Router } from 'express';
import { managerController } from './manager.controller';
import { managerAuthMiddleware } from '../../common/middleware/manager-auth.middleware';

const router: Router = Router();

// All manager routes require manager authentication
router.use(managerAuthMiddleware);

router.get('/businesses', (req, res, next) => managerController.listBusinesses(req, res, next));
router.get('/businesses/:businessId', (req, res, next) => managerController.getBusiness(req, res, next));
router.post('/businesses', (req, res, next) => managerController.createBusiness(req, res, next));
router.post('/businesses/:businessId/users/:userId/provisional-password', (req, res, next) => managerController.generateProvisionalPassword(req, res, next));
router.post('/businesses/:businessId/block', (req, res, next) => managerController.blockBusiness(req, res, next));
router.post('/businesses/:businessId/unblock', (req, res, next) => managerController.unblockBusiness(req, res, next));

export { router as managerRoutes };