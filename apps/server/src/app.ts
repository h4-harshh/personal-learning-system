import { API_ROUTES, APP_CONFIG } from '@pls/config';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middleware/error-handler.js';
import { notFoundHandler } from './middleware/not-found.js';
import { authRouter } from './routes/auth.routes.js';
import { healthRouter } from './routes/health.js';
import { userRouter } from './routes/user.routes.js';

export function createApp(): Express {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.WEB_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  app.use(API_ROUTES.health, healthRouter);
  app.use(`${APP_CONFIG.apiPrefix}/auth`, authRouter);
  app.use(`${APP_CONFIG.apiPrefix}/users`, userRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
