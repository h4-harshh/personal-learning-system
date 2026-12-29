import type {
  ExportFormat,
  ImportConfirmResponse,
  ImportPreviewResponse,
} from '@pls/shared-types';
import type { ExportQueryInput } from '@pls/shared-validation';
import type { NextFunction, Request, Response } from 'express';
import { importExportService } from '../services/import-export.service.js';
import { AppError } from '../utils/app-error.js';
import { requireUserId } from '../utils/auth-context.js';

function requireUploadedFile(req: Request): Express.Multer.File {
  if (!req.file) {
    throw new AppError(400, 'FILE_REQUIRED', 'Please upload a .csv or .xlsx file');
  }
  return req.file;
}

export const importExportController = {
  async template(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const format = (req.query['format'] === 'xlsx' ? 'xlsx' : 'csv') as ExportFormat;
      const result = await importExportService.getTemplate(format);
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.status(200).send(result.buffer);
    } catch (error) {
      next(error);
    }
  },

  async preview(
    req: Request,
    res: Response<ImportPreviewResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const file = requireUploadedFile(req);
      const preview = await importExportService.previewImport(requireUserId(req), file);
      res.status(200).json({ success: true, data: preview });
    } catch (error) {
      next(error);
    }
  },

  async confirm(
    req: Request,
    res: Response<ImportConfirmResponse>,
    next: NextFunction,
  ): Promise<void> {
    try {
      const file = requireUploadedFile(req);
      const skipDuplicates = req.query['skipDuplicates'] === 'true';
      const result = await importExportService.confirmImport(
        requireUserId(req),
        file,
        skipDuplicates,
      );
      res.status(201).json({
        success: true,
        data: result,
        message: 'Learning plan imported successfully',
      });
    } catch (error) {
      next(error);
    }
  },

  async exportData(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { type, format } = req.validatedQuery as ExportQueryInput;
      const result = await importExportService.exportData(requireUserId(req), type, format);
      res.setHeader('Content-Type', result.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
      res.status(200).send(result.buffer);
    } catch (error) {
      next(error);
    }
  },
};
