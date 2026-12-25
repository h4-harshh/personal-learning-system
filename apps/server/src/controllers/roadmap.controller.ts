import type { DeleteResponse, RoadmapResponse, RoadmapsResponse } from '@pls/shared-types';
import type { CreateRoadmapInput, UpdateRoadmapInput } from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { roadmapService } from '../services/roadmap.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const roadmapController = {
  async list(req: Request, res: Response<RoadmapsResponse>, next: NextFunction): Promise<void> {
    try {
      const roadmaps = await roadmapService.list(requireUserId(req));
      res.status(200).json({ success: true, data: roadmaps });
    } catch (error) {
      next(error);
    }
  },

  async getById(req: Request, res: Response<RoadmapResponse>, next: NextFunction): Promise<void> {
    try {
      const roadmap = await roadmapService.getById(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: roadmap });
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response<RoadmapResponse>, next: NextFunction): Promise<void> {
    try {
      const roadmap = await roadmapService.create(
        requireUserId(req),
        req.body as CreateRoadmapInput,
      );
      res.status(201).json({ success: true, data: roadmap, message: 'Roadmap created' });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response<RoadmapResponse>, next: NextFunction): Promise<void> {
    try {
      const roadmap = await roadmapService.update(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as UpdateRoadmapInput,
      );
      res.status(200).json({ success: true, data: roadmap, message: 'Roadmap updated' });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response<DeleteResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await roadmapService.delete(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: result, message: 'Roadmap deleted' });
    } catch (error) {
      next(error);
    }
  },
};
