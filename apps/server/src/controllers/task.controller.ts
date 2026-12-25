import type {
  DeleteResponse,
  RoadmapNodesListResponse,
  TaskResponse,
  TasksResponse,
} from '@pls/shared-types';
import type {
  CreateTaskInput,
  ListTasksQueryInput,
  UpdateTaskInput,
} from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { taskService } from '../services/task.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const taskController = {
  async list(req: Request, res: Response<TasksResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await taskService.list(
        requireUserId(req),
        req.validatedQuery as ListTasksQueryInput,
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getById(req: Request, res: Response<TaskResponse>, next: NextFunction): Promise<void> {
    try {
      const task = await taskService.getById(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: task });
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response<TaskResponse>, next: NextFunction): Promise<void> {
    try {
      const task = await taskService.create(requireUserId(req), req.body as CreateTaskInput);
      res.status(201).json({ success: true, data: task, message: 'Task created' });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response<TaskResponse>, next: NextFunction): Promise<void> {
    try {
      const task = await taskService.update(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as UpdateTaskInput,
      );
      res.status(200).json({ success: true, data: task, message: 'Task updated' });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response<DeleteResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await taskService.delete(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: result, message: 'Task deleted' });
    } catch (error) {
      next(error);
    }
  },

  async linkRoadmapNode(
    req: Request,
    res: Response<TaskResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const task = await taskService.linkRoadmapNode(
        requireUserId(req),
        requireParam(req, 'taskId'),
        requireParam(req, 'nodeId'),
      );
      res.status(200).json({ success: true, data: task, message: 'Roadmap topic linked to task' });
    } catch (error) {
      next(error);
    }
  },

  async unlinkRoadmapNode(
    req: Request,
    res: Response<TaskResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const task = await taskService.unlinkRoadmapNode(
        requireUserId(req),
        requireParam(req, 'taskId'),
        requireParam(req, 'nodeId'),
      );
      res
        .status(200)
        .json({ success: true, data: task, message: 'Roadmap topic unlinked from task' });
    } catch (error) {
      next(error);
    }
  },

  async listLinkedRoadmapNodes(
    req: Request,
    res: Response<RoadmapNodesListResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const nodes = await taskService.listLinkedRoadmapNodes(
        requireUserId(req),
        requireParam(req, 'taskId'),
      );
      res.status(200).json({ success: true, data: nodes });
    } catch (error) {
      next(error);
    }
  },
};
