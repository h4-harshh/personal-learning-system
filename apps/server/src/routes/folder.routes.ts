import {
  createFolderSchema,
  listFoldersQuerySchema,
  updateFolderSchema,
} from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { folderController } from '../controllers/folder.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody, validateQuery } from '../middleware/validate.js';

export const folderRouter: ExpressRouter = Router();

folderRouter.use(authenticate);

folderRouter.get('/', validateQuery(listFoldersQuerySchema), folderController.list);
folderRouter.post('/', validateBody(createFolderSchema), folderController.create);
folderRouter.get('/:id', folderController.getById);
folderRouter.patch('/:id', validateBody(updateFolderSchema), folderController.update);
folderRouter.delete('/:id', folderController.delete);
