import {
  createRevisionScheduleSchema,
  listRevisionsQuerySchema,
  rescheduleRevisionSchema,
} from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { revisionController } from '../controllers/revision.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody, validateQuery } from '../middleware/validate.js';

export const revisionRouter: ExpressRouter = Router();

revisionRouter.use(authenticate);

revisionRouter.get('/', validateQuery(listRevisionsQuerySchema), revisionController.list);
revisionRouter.post(
  '/',
  validateBody(createRevisionScheduleSchema),
  revisionController.createSchedule,
);
revisionRouter.post('/:id/complete', revisionController.complete);
revisionRouter.post('/:id/cancel', revisionController.cancel);
revisionRouter.post(
  '/:id/reschedule',
  validateBody(rescheduleRevisionSchema),
  revisionController.reschedule,
);
