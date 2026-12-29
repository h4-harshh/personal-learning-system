import type { HealthCheckResponse } from '@pls/shared-types';
import { formatIsoDate } from '@pls/shared-utils';
import { Router, type Router as ExpressRouter } from 'express';
import { getDatabaseStatus } from '../config/database.js';
import { env } from '../config/env.js';

export const healthRouter: ExpressRouter = Router();

healthRouter.get('/', (_req, res) => {
  const dbStatus = getDatabaseStatus();
  const isHealthy = env.NODE_ENV !== 'production' || dbStatus === 'connected';

  const payload: HealthCheckResponse = {
    success: true,
    data: {
      status: 'ok',
      service: '@pls/server',
      environment: env.NODE_ENV,
      timestamp: formatIsoDate(),
      uptimeSeconds: Math.floor(process.uptime()),
      database: {
        status: dbStatus,
      },
    },
  };

  res.status(isHealthy ? 200 : 503).json(payload);
});
