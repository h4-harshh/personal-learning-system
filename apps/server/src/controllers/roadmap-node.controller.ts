import type {
  DeleteResponse,
  RoadmapNodeResponse,
  RoadmapNodesTreeResponse,
  TaskListResponse,
} from '@pls/shared-types';
import type {
  CreateRoadmapNodeInput,
  MoveRoadmapNodeInput,
  UpdateRoadmapNodeInput,
} from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { roadmapNodeService } from '../services/roadmap-node.service.js';
import { taskService } from '../services/task.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const roadmapNodeController = {
  async getTree(
    req: Request,
    res: Response<RoadmapNodesTreeResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const tree = await roadmapNodeService.getTree(
        requireUserId(req),
        requireParam(req, 'roadmapId'),
      );
      res.status(200).json({ success: true, data: tree });
    } catch (error) {
      next(error);
    }
  },

  async create(
    req: Request,
    res: Response<RoadmapNodeResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const node = await roadmapNodeService.create(
        requireUserId(req),
        requireParam(req, 'roadmapId'),
        req.body as CreateRoadmapNodeInput,
      );
      res.status(201).json({ success: true, data: node, message: 'Roadmap topic created' });
    } catch (error) {
      next(error);
    }
  },

  async update(
    req: Request,
    res: Response<RoadmapNodeResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const node = await roadmapNodeService.update(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as UpdateRoadmapNodeInput,
      );
      res.status(200).json({ success: true, data: node, message: 'Roadmap topic updated' });
    } catch (error) {
      next(error);
    }
  },

  async move(
    req: Request,
    res: Response<RoadmapNodeResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const node = await roadmapNodeService.move(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as MoveRoadmapNodeInput,
      );
      res.status(200).json({ success: true, data: node, message: 'Roadmap topic moved' });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response<DeleteResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await roadmapNodeService.delete(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: result, message: 'Roadmap topic deleted' });
    } catch (error) {
      next(error);
    }
  },

  async listTasks(req: Request, res: Response<TaskListResponse>, next: NextFunction): Promise<void> {
    try {
      const tasks = await taskService.listTasksForRoadmapNode(
        requireUserId(req),
        requireParam(req, 'nodeId'),
      );
      res.status(200).json({ success: true, data: tasks });
    } catch (error) {
      next(error);
    }
  },
};
