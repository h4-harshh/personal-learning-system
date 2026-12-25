import { APP_CONFIG } from '@pls/config';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const durationRegex = /^\d+[smhd]$/;

const rawEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(APP_CONFIG.defaultServerPort),
  MONGODB_URI: z.string().trim().optional(),
  JWT_ACCESS_SECRET: z.string().trim().optional(),
  JWT_ACCESS_EXPIRES_IN: z
    .string()
    .trim()
    .regex(durationRegex, 'JWT_ACCESS_EXPIRES_IN must match <number><s|m|h|d>')
    .default(APP_CONFIG.auth.defaultAccessExpiresIn),
  REFRESH_TOKEN_SECRET: z.string().trim().optional(),
  REFRESH_TOKEN_EXPIRES_IN: z
    .string()
    .trim()
    .regex(durationRegex, 'REFRESH_TOKEN_EXPIRES_IN must match <number><s|m|h|d>')
    .default(APP_CONFIG.auth.defaultRefreshExpiresIn),
  WEB_ORIGIN: z.string().trim().optional(),
  CORS_ORIGIN: z.string().trim().optional(),
  APP_VERSION: z.string().trim().min(1).default('0.1.0'),
});

const parsed = rawEnvSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid server environment configuration');
}

const data = parsed.data;
const isTest = data.NODE_ENV === 'test';
const isProduction = data.NODE_ENV === 'production';

const jwtAccessSecret =
  data.JWT_ACCESS_SECRET || (isTest ? 'test-only-jwt-access-secret-key-min-32-chars' : undefined);
const refreshTokenSecret =
  data.REFRESH_TOKEN_SECRET ||
  (isTest ? 'test-only-refresh-token-secret-key-min-32-chars' : undefined);

if (!jwtAccessSecret || jwtAccessSecret.length < 16) {
  throw new Error('JWT_ACCESS_SECRET must be set and at least 16 characters long');
}

if (!refreshTokenSecret || refreshTokenSecret.length < 16) {
  throw new Error('REFRESH_TOKEN_SECRET must be set and at least 16 characters long');
}

if (jwtAccessSecret === refreshTokenSecret) {
  throw new Error('JWT_ACCESS_SECRET and REFRESH_TOKEN_SECRET must be different');
}

if (isProduction) {
  if (!data.MONGODB_URI) {
    throw new Error('MONGODB_URI is required in production');
  }
  if (jwtAccessSecret.length < 32 || refreshTokenSecret.length < 32) {
    throw new Error(
      'JWT_ACCESS_SECRET and REFRESH_TOKEN_SECRET must be at least 32 characters in production',
    );
  }
}

const webOrigin = data.WEB_ORIGIN || data.CORS_ORIGIN || 'http://localhost:5173';

export const env = {
  NODE_ENV: data.NODE_ENV,
  PORT: data.PORT,
  MONGODB_URI: data.MONGODB_URI,
  JWT_ACCESS_SECRET: jwtAccessSecret,
  JWT_ACCESS_EXPIRES_IN: data.JWT_ACCESS_EXPIRES_IN,
  REFRESH_TOKEN_SECRET: refreshTokenSecret,
  REFRESH_TOKEN_EXPIRES_IN: data.REFRESH_TOKEN_EXPIRES_IN,
  WEB_ORIGIN: webOrigin,
  APP_VERSION: data.APP_VERSION,
} as const;
