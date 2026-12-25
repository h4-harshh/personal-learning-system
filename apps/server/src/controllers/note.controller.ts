import type { DeleteResponse, NoteResponse, NotesResponse } from '@pls/shared-types';
import type {
  CreateNoteInput,
  ListNotesQueryInput,
  UpdateNoteInput,
} from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { noteService } from '../services/note.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const noteController = {
  async list(req: Request, res: Response<NotesResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await noteService.list(
        requireUserId(req),
        req.validatedQuery as ListNotesQueryInput,
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async getById(req: Request, res: Response<NoteResponse>, next: NextFunction): Promise<void> {
    try {
      const note = await noteService.getById(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: note });
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response<NoteResponse>, next: NextFunction): Promise<void> {
    try {
      const note = await noteService.create(requireUserId(req), req.body as CreateNoteInput);
      res.status(201).json({ success: true, data: note, message: 'Note created' });
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response<NoteResponse>, next: NextFunction): Promise<void> {
    try {
      const note = await noteService.update(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as UpdateNoteInput,
      );
      res.status(200).json({ success: true, data: note, message: 'Note updated' });
    } catch (error) {
      next(error);
    }
  },

  async delete(req: Request, res: Response<DeleteResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await noteService.delete(requireUserId(req), requireParam(req, 'id'));
      res.status(200).json({ success: true, data: result, message: 'Note deleted' });
    } catch (error) {
      next(error);
    }
  },
};
