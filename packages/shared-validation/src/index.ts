import { APP_CONFIG } from '@pls/config';
import { z } from 'zod';

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(APP_CONFIG.pagination.defaultPage),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(APP_CONFIG.pagination.maxLimit)
    .default(APP_CONFIG.pagination.defaultLimit),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const apiErrorPayloadSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  details: z.unknown().optional(),
});

export const healthCheckDataSchema = z.object({
  status: z.literal('ok'),
  service: z.string().min(1),
  environment: z.string().min(1),
  timestamp: z.string().datetime(),
  uptimeSeconds: z.number().nonnegative(),
  database: z.object({
    status: z.enum(['connected', 'disconnected', 'connecting', 'disconnecting']),
  }),
});
