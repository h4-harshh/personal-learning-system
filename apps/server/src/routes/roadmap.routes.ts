import {
  createRoadmapNodeSchema,
  createRoadmapSchema,
  updateRoadmapSchema,
} from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { roadmapNodeController } from '../controllers/roadmap-node.controller.js';
import { roadmapController } from '../controllers/roadmap.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';

export const roadmapRouter: ExpressRouter = Router();

roadmapRouter.use(authenticate);

roadmapRouter.get('/', roadmapController.list);
roadmapRouter.post('/', validateBody(createRoadmapSchema), roadmapController.create);
roadmapRouter.get('/:id', roadmapController.getById);
roadmapRouter.patch('/:id', validateBody(updateRoadmapSchema), roadmapController.update);
roadmapRouter.delete('/:id', roadmapController.delete);

roadmapRouter.get('/:roadmapId/nodes', roadmapNodeController.getTree);
roadmapRouter.post(
  '/:roadmapId/nodes',
  validateBody(createRoadmapNodeSchema),
  roadmapNodeController.create,
);
