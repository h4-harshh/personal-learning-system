import type { DeleteResponse, TagResponse, TagsResponse } from '@pls/shared-types';
import type { CreateTagInput, UpdateTagInput } from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { tagService } from '../services/tag.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const tagController = {
  async list(req: Request, res: Response<TagsResponse>, next: NextFunction): Promise<void> {
    try {
      const tags = await tagService.list(requireUserId(req));
      res.status(200).json({ success: true, data: tags });
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response<TagResponse>, next: NextFunction): Promise<void> {
    try {
      const tag = await tagService.create(requireUserId(req), req.body as CreateTagInput);
      res.status(201).json({ success: true, data: tag, message: 'Tag created' });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response<TagResponse>, next: NextFunction): Promise<void> {
    try {
      const tag = await tagService.update(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as UpdateTagInput,
      );
      res.status(200).json({ success: true, data: tag, message: 'Tag updated' });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response<DeleteResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await tagService.delete(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: result, message: 'Tag deleted' });
    } catch (error) {
      next(error);
    }
  },
};
