import { API_ROUTES } from '@pls/config';
import type {
  ApiErrorPayload,
  ApiErrorResponse,
  AuthResponse,
  HealthCheckResponse,
  LoginRequest,
  LogoutResponse,
  RefreshRequest,
  RefreshResponse,
  RegisterRequest,
  UpdatePreferencesRequest,
  UpdateProfileRequest,
  UserPreferencesResponse,
  UserProfileResponse,
} from '@pls/shared-types';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, payload: ApiErrorPayload) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = payload.code;
    this.details = payload.details;
  }
}

export interface ApiClientConfig {
  baseUrl: string;
  getHeaders?: () => Promise<Record<string, string>> | Record<string, string>;
  fetchImpl?: typeof fetch;
  credentials?: RequestCredentials;
}

export interface RequestOptions extends Omit<RequestInit, 'body' | 'headers'> {
  body?: unknown;
  headers?: Record<string, string>;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

export function createApiClient(config: ApiClientConfig) {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  const fetchFn = config.fetchImpl ?? globalThis.fetch;

  async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { body, headers: customHeaders, ...restOptions } = options;
    const dynamicHeaders = config.getHeaders ? await config.getHeaders() : {};
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...dynamicHeaders,
      ...customHeaders,
    };

    const init: RequestInit = {
      ...(config.credentials !== undefined ? { credentials: config.credentials } : {}),
      ...restOptions,
      headers,
    };

    if (body !== undefined) {
      headers['Content-Type'] = headers['Content-Type'] ?? 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }

    const url = `${baseUrl}${path.startsWith('/') ? path : `/${path}`}`;
    const response = await fetchFn(url, init);
    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? ((await response.json()) as unknown) : null;

    if (!response.ok) {
      const errorBody = payload as Partial<ApiErrorResponse> | null;
      const errorPayload: ApiErrorPayload = errorBody?.error ?? {
        code: 'HTTP_ERROR',
        message: `Request failed with status ${response.status}`,
      };
      throw new ApiClientError(response.status, errorPayload);
    }

    return payload as T;
  }

  return {
    request,
    getHealth: () => request<HealthCheckResponse>(API_ROUTES.health, { method: 'GET' }),
    register: (body: RegisterRequest) =>
      request<AuthResponse>(API_ROUTES.auth.register, { method: 'POST', body }),
    login: (body: LoginRequest) =>
      request<AuthResponse>(API_ROUTES.auth.login, { method: 'POST', body }),
    refresh: (body?: RefreshRequest) =>
      request<RefreshResponse>(API_ROUTES.auth.refresh, {
        method: 'POST',
        ...(body !== undefined ? { body } : {}),
      }),
    logout: (body?: RefreshRequest) =>
      request<LogoutResponse>(API_ROUTES.auth.logout, {
        method: 'POST',
        ...(body !== undefined ? { body } : {}),
      }),
    getMe: () => request<UserProfileResponse>(API_ROUTES.auth.me, { method: 'GET' }),
    getProfile: () => request<UserProfileResponse>(API_ROUTES.users.me, { method: 'GET' }),
    updateProfile: (body: UpdateProfileRequest) =>
      request<UserProfileResponse>(API_ROUTES.users.me, { method: 'PATCH', body }),
    getPreferences: () =>
      request<UserPreferencesResponse>(API_ROUTES.users.preferences, { method: 'GET' }),
    updatePreferences: (body: UpdatePreferencesRequest) =>
      request<UserPreferencesResponse>(API_ROUTES.users.preferences, { method: 'PATCH', body }),
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;
