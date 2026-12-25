import {
  createNoteSchema,
  listNotesQuerySchema,
  updateNoteSchema,
} from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { noteController } from '../controllers/note.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody, validateQuery } from '../middleware/validate.js';

export const noteRouter: ExpressRouter = Router();

noteRouter.use(authenticate);

noteRouter.get('/', validateQuery(listNotesQuerySchema), noteController.list);
noteRouter.post('/', validateBody(createNoteSchema), noteController.create);
noteRouter.get('/:id', noteController.getById);
noteRouter.patch('/:id', validateBody(updateNoteSchema), noteController.update);
noteRouter.delete('/:id', noteController.delete);
