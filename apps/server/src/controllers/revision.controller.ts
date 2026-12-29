import type {
  CompleteRevisionResponse,
  RevisionResponse,
  RevisionsResponse,
} from '@pls/shared-types';
import type {
  CreateRevisionScheduleInput,
  ListRevisionsQueryInput,
  RescheduleRevisionInput,
} from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { revisionService } from '../services/revision.service.js';
import { requireParam, requireUserId } from '../utils/auth-context.js';

export const revisionController = {
  async list(req: Request, res: Response<RevisionsResponse>, next: NextFunction): Promise<void> {
    try {
      const result = await revisionService.list(
        requireUserId(req),
        req.validatedQuery as ListRevisionsQueryInput,
      );
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  },

  async createSchedule(
    req: Request,
    res: Response<RevisionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const revision = await revisionService.createSchedule(
        requireUserId(req),
        req.body as CreateRevisionScheduleInput,
      );
      res.status(201).json({
        success: true,
        data: revision,
        message: 'Revision schedule created',
      });
    } catch (error) {
      next(error);
    }
  },

  async complete(
    req: Request,
    res: Response<CompleteRevisionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const result = await revisionService.complete(
        requireUserId(req),
        requireParam(req, 'id'),
      );
      res.status(200).json({
        success: true,
        data: result,
        message: result.scheduleFinished
          ? 'Final revision completed'
          : 'Revision completed and next revision scheduled',
      });
    } catch (error) {
      next(error);
    }
  },

  async cancel(
    req: Request,
    res: Response<RevisionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const revision = await revisionService.cancel(
        requireUserId(req),
        requireParam(req, 'id'),
      );
      res.status(200).json({
        success: true,
        data: revision,
        message: 'Revision schedule cancelled',
      });
    } catch (error) {
      next(error);
    }
  },

  async reschedule(
    req: Request,
    res: Response<RevisionResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const revision = await revisionService.reschedule(
        requireUserId(req),
        requireParam(req, 'id'),
        req.body as RescheduleRevisionInput,
      );
      res.status(200).json({
        success: true,
        data: revision,
        message: 'Revision rescheduled',
      });
    } catch (error) {
      next(error);
    }
  },
};
