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
  auth: {
    refreshCookieName: 'pls_refresh_token',
    defaultAccessExpiresIn: '15m',
    defaultRefreshExpiresIn: '30d',
  },
  defaults: {
    timezone: 'UTC',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 15, 30],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
} as const;

export const DEFAULT_REVISION_SCHEDULE_INTERVALS = [1, 3, 7, 28, 90] as const;

export const API_ROUTES = {
  health: `${APP_CONFIG.apiPrefix}/health`,
  auth: {
    register: `${APP_CONFIG.apiPrefix}/auth/register`,
    login: `${APP_CONFIG.apiPrefix}/auth/login`,
    refresh: `${APP_CONFIG.apiPrefix}/auth/refresh`,
    logout: `${APP_CONFIG.apiPrefix}/auth/logout`,
    me: `${APP_CONFIG.apiPrefix}/auth/me`,
  },
  users: {
    me: `${APP_CONFIG.apiPrefix}/users/me`,
    preferences: `${APP_CONFIG.apiPrefix}/users/preferences`,
  },
  folders: `${APP_CONFIG.apiPrefix}/folders`,
  tags: `${APP_CONFIG.apiPrefix}/tags`,
  tasks: `${APP_CONFIG.apiPrefix}/tasks`,
  roadmaps: `${APP_CONFIG.apiPrefix}/roadmaps`,
  roadmapNodes: `${APP_CONFIG.apiPrefix}/roadmap-nodes`,
  notes: `${APP_CONFIG.apiPrefix}/notes`,
  revisions: `${APP_CONFIG.apiPrefix}/revisions`,
  importExport: `${APP_CONFIG.apiPrefix}/import-export`,
} as const;
