import { moveRoadmapNodeSchema, updateRoadmapNodeSchema } from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { roadmapNodeController } from '../controllers/roadmap-node.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';

export const roadmapNodeRouter: ExpressRouter = Router();

roadmapNodeRouter.use(authenticate);

roadmapNodeRouter.patch('/:id', validateBody(updateRoadmapNodeSchema), roadmapNodeController.update);
roadmapNodeRouter.patch('/:id/move', validateBody(moveRoadmapNodeSchema), roadmapNodeController.move);
roadmapNodeRouter.delete('/:id', roadmapNodeController.delete);
roadmapNodeRouter.get('/:nodeId/tasks', roadmapNodeController.listTasks);
