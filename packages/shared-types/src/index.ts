export type EntityId = string;

export type ISODateString = string;

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: ApiErrorPayload;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface HealthCheckData {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: ISODateString;
  uptimeSeconds: number;
  database: {
    status: 'connected' | 'disconnected' | 'connecting' | 'disconnecting';
  };
}

export type HealthCheckResponse = ApiResponse<HealthCheckData>;

export type ThemePreference = 'light' | 'dark' | 'system';

export interface UserPreferences {
  timezone: string;
  theme: ThemePreference;
  revisionIntervals: number[];
  dailySummaryEnabled: boolean;
  dailySummaryTime: string;
  notificationsEnabled: boolean;
}

export interface User {
  id: EntityId;
  name: string;
  email: string;
  preferences: UserPreferences;
  isActive: boolean;
  createdAt: ISODateString;
  updatedAt: ISODateString;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  timezone?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RefreshRequest {
  refreshToken?: string;
}

export interface AuthSessionData {
  user: User;
  accessToken: string;
  expiresIn: string;
  refreshToken?: string;
}

export interface RefreshSessionData {
  accessToken: string;
  expiresIn: string;
  refreshToken?: string;
}

export interface LogoutData {
  loggedOut: boolean;
}

export interface UpdateProfileRequest {
  name?: string;
}

export type UpdatePreferencesRequest = Partial<UserPreferences>;

export type AuthResponse = ApiResponse<AuthSessionData>;
export type RefreshResponse = ApiResponse<RefreshSessionData>;
export type LogoutResponse = ApiResponse<LogoutData>;
export type UserProfileResponse = ApiResponse<User>;
export type UserPreferencesResponse = ApiResponse<UserPreferences>;
