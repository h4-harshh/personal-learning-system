import { createApiClient } from '@pls/api-client';
import { APP_CONFIG } from '@pls/config';

const apiBaseUrl =
  import.meta.env.VITE_API_BASE_URL ?? `http://localhost:${APP_CONFIG.defaultServerPort}`;

export const apiClient = createApiClient({
  baseUrl: apiBaseUrl,
});
