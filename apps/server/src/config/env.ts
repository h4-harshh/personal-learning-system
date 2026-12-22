import { APP_CONFIG } from '@pls/config';
import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(APP_CONFIG.defaultServerPort),
  MONGODB_URI: z.string().trim().optional(),
  CORS_ORIGIN: z.string().trim().default('http://localhost:5173'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid server environment configuration');
}

export const env = parsed.data;
