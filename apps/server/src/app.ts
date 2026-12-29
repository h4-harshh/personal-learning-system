import { API_ROUTES, APP_CONFIG } from '@pls/config';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { authRouter } from './routes/auth.routes.js';
import { folderRouter } from './routes/folder.routes.js';
import { healthRouter } from './routes/health.js';
import { importExportRouter } from './routes/import-export.routes.js';
import { noteRouter } from './routes/note.routes.js';
import { revisionRouter } from './routes/revision.routes.js';
import { roadmapNodeRouter } from './routes/roadmap-node.routes.js';
import { roadmapRouter } from './routes/roadmap.routes.js';
import { tagRouter } from './routes/tag.routes.js';
import { taskRouter } from './routes/task.routes.js';
import { userRouter } from './routes/user.routes.js';

export function createApp(): Express {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN.split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.use(API_ROUTES.health, healthRouter);
  app.use(`${APP_CONFIG.apiPrefix}/auth`, authRouter);
  app.use(`${APP_CONFIG.apiPrefix}/users`, userRouter);
  app.use(API_ROUTES.folders, folderRouter);
  app.use(API_ROUTES.tags, tagRouter);
  app.use(API_ROUTES.tasks, taskRouter);
  app.use(API_ROUTES.roadmaps, roadmapRouter);
  app.use(API_ROUTES.roadmapNodes, roadmapNodeRouter);
  app.use(API_ROUTES.notes, noteRouter);
  app.use(API_ROUTES.revisions, revisionRouter);
  app.use(API_ROUTES.importExport, importExportRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
