import { exportQuerySchema } from '@pls/shared-validation';
import { Router, type NextFunction, type Request, type Response, type Router as ExpressRouter } from 'express';
import multer from 'multer';
import { importExportController } from '../controllers/import-export.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateQuery } from '../middleware/validate.js';
import { AppError } from '../utils/app-error.js';
import { MAX_IMPORT_FILE_BYTES } from '../utils/spreadsheet.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMPORT_FILE_BYTES,
    files: 1,
  },
});

function handleUpload(req: Request, res: Response, next: NextFunction): void {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      next(new AppError(400, 'FILE_TOO_LARGE', 'File exceeds maximum allowed size of 2 MB'));
      return;
    }
    next(new AppError(400, 'UPLOAD_ERROR', err instanceof Error ? err.message : 'File upload failed'));
  });
}

export const importExportRouter: ExpressRouter = Router();

importExportRouter.use(authenticate);

importExportRouter.get('/template', importExportController.template);
importExportRouter.post('/import/preview', handleUpload, importExportController.preview);
importExportRouter.post('/import/confirm', handleUpload, importExportController.confirm);
importExportRouter.get('/export', validateQuery(exportQuerySchema), importExportController.exportData);
