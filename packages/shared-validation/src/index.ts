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

export const themePreferenceSchema = z.enum(['light', 'dark', 'system']);

export const userPreferencesSchema = z.object({
  timezone: z.string().trim().min(1).max(100),
  theme: themePreferenceSchema,
  revisionIntervals: z.array(z.number().int().min(1).max(365)).min(1).max(20),
  dailySummaryEnabled: z.boolean(),
  dailySummaryTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'dailySummaryTime must be in HH:mm format'),
  notificationsEnabled: z.boolean(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number'),
  timezone: z.string().trim().min(1).max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Invalid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required').max(128),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().trim().min(1).optional(),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100).optional(),
  })
  .strict();

export const updatePreferencesSchema = userPreferencesSchema.partial().strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type UpdatePreferencesInput = z.infer<typeof updatePreferencesSchema>;
