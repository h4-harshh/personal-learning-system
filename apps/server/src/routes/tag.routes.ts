import { createTagSchema, updateTagSchema } from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { tagController } from '../controllers/tag.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';

export const tagRouter: ExpressRouter = Router();

tagRouter.use(authenticate);

tagRouter.get('/', tagController.list);
tagRouter.post('/', validateBody(createTagSchema), tagController.create);
tagRouter.patch('/:id', validateBody(updateTagSchema), tagController.update);
tagRouter.delete('/:id', tagController.delete);
