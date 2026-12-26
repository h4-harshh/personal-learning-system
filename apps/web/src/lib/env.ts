import { APP_CONFIG } from '@pls/config';

const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL;

export const webEnv = {
  apiBaseUrl:
    typeof rawApiBaseUrl === 'string' && rawApiBaseUrl.trim().length > 0
      ? rawApiBaseUrl.trim()
      : `http://localhost:${APP_CONFIG.defaultServerPort}`,
  mode: import.meta.env.MODE,
  isDev: import.meta.env.DEV,
  isProd: import.meta.env.PROD,
} as const;
