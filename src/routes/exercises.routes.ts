import { Router } from 'express';
import { param } from 'express-validator';
import { authenticate } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { getCatalog, getExerciseMediaFile } from '../controllers/exercises.controller';

const router = Router();

router.use(authenticate);

router.get('/catalog', getCatalog);

router.get(
  '/:name/media/:kind',
  [param('name').trim().notEmpty(), param('kind').isIn(['image', 'gif'])],
  validate,
  getExerciseMediaFile
);

export default router;
