export const APP_CONFIG = {
  name: 'Personal Learning System',
  shortName: 'PLS',
  apiVersion: 'v1',
  apiPrefix: '/api/v1',
  defaultServerPort: 4000,
  defaultWebPort: 5173,
  pagination: {
    defaultPage: 1,
    defaultLimit: 20,
    maxLimit: 100,
  },
} as const;

export const API_ROUTES = {
  health: `${APP_CONFIG.apiPrefix}/health`,
} as const;
