import {
  createTaskSchema,
  listTasksQuerySchema,
  updateTaskSchema,
} from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { taskController } from '../controllers/task.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody, validateQuery } from '../middleware/validate.js';

export const taskRouter: ExpressRouter = Router();

taskRouter.use(authenticate);

taskRouter.get('/', validateQuery(listTasksQuerySchema), taskController.list);
taskRouter.post('/', validateBody(createTaskSchema), taskController.create);
taskRouter.get('/:id', taskController.getById);
taskRouter.patch('/:id', validateBody(updateTaskSchema), taskController.update);
taskRouter.delete('/:id', taskController.delete);

taskRouter.get('/:taskId/roadmap-nodes', taskController.listLinkedRoadmapNodes);
taskRouter.post('/:taskId/roadmap-nodes/:nodeId', taskController.linkRoadmapNode);
taskRouter.delete('/:taskId/roadmap-nodes/:nodeId', taskController.unlinkRoadmapNode);
