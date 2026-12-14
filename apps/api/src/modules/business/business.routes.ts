import { Router, Request, Response, NextFunction } from 'express';
import { ownerOnly } from '../../common/owner';
import { businessController } from './business.controller';
import { profileRoutes } from './profile.routes';

const router: Router = Router();

const onlyOwner = (req: Request, _res: Response, next: NextFunction) => {
  try {
    ownerOnly(req);
    next();
  } catch (error) {
    next(error);
  }
};

// Antes de '/:id'
router.use('/profile', profileRoutes);

// Business routes
router.get('/', (req, res, next) => businessController.getCurrent(req, res, next));
router.put('/', onlyOwner, (req, res, next) => businessController.update(req, res, next));
router.post('/activate', (req, res, next) => businessController.activate(req, res, next));

// Professional routes
router.get('/professionals', (req, res, next) => businessController.getProfessionals(req, res, next));
router.post('/professionals', (req, res, next) => businessController.addProfessional(req, res, next));
router.put('/professionals/:id', (req, res, next) => businessController.updateProfessional(req, res, next));
router.delete('/professionals/:id', (req, res, next) => businessController.removeProfessional(req, res, next));

// Working hours routes
router.get('/hours', (req, res, next) => businessController.getWorkingHours(req, res, next));
router.put('/hours', onlyOwner, (req, res, next) => businessController.setWorkingHours(req, res, next));

// Deixar o parâmetro dinâmico depois de /hours e /professionals.
router.get('/:id', (req, res, next) => businessController.getById(req, res, next));

// Public onboarding (no auth required) - moved to separate public route
export const publicBusinessRoutes: Router = Router();
publicBusinessRoutes.post('/onboarding', (req, res, next) => businessController.create(req, res, next));

export { router as businessRoutes };
