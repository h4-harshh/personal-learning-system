import type {
  DeleteResponse,
  FolderResponse,
  FoldersResponse,
  FolderTreeResponse,
} from '@pls/shared-types';
import type { CreateFolderInput, UpdateFolderInput } from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { folderService } from '../services/folder.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const folderController = {
  async list(
    req: Request,
    res: Response<FoldersResponse | FolderTreeResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const userId = requireUserId(req);
      const query = req.validatedQuery as { tree?: boolean } | undefined;
      if (query?.tree) {
        const tree = await folderService.listTree(userId);
        res.status(200).json({ success: true, data: tree });
        return;
      }
      const folders = await folderService.list(userId);
      res.status(200).json({ success: true, data: folders });
    } catch (error) {
      next(error);
    }
  },

  async getById(req: Request, res: Response<FolderResponse>, next: NextFunction): Promise<void> {
    try {
      const folder = await folderService.getById(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: folder });
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response<FolderResponse>, next: NextFunction): Promise<void> {
    try {
      const folder = await folderService.create(
        requireUserId(req),
        req.body as CreateFolderInput,
      );
      res.status(201).json({ success: true, data: folder, message: 'Folder created' });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response<FolderResponse>, next: NextFunction): Promise<void> {
    try {
      const folder = await folderService.update(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as UpdateFolderInput,
      );
      res.status(200).json({ success: true, data: folder, message: 'Folder updated' });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response<DeleteResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await folderService.delete(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: result, message: 'Folder deleted' });
    } catch (error) {
      next(error);
    }
  },
};
