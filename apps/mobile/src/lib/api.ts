import { ApiClientError, createApiClient } from '@pls/api-client';
import { API_ROUTES } from '@pls/config';
import type { LoginRequest, RefreshResponse, RegisterRequest } from '@pls/shared-types';
import { mobileEnv } from '../config/env';
import { useAuthStore } from '../store/auth';
import { mobileQueryClient } from './query-client';
import { secureTokenStorage, type SecureTokenStorage } from './secure-storage';

const NON_RETRYABLE_AUTH_PATHS = [
  API_ROUTES.auth.login,
  API_ROUTES.auth.register,
  API_ROUTES.auth.refresh,
  API_ROUTES.auth.logout,
];

function isNonRetryableAuthRequest(input: RequestInfo | URL): boolean {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  return NON_RETRYABLE_AUTH_PATHS.some((path) => url.includes(path));
}

function toSafeLogUrl(input: RequestInfo | URL): string {
  const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  try {
    const parsed = new URL(raw);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return raw.split('?')[0] ?? raw;
  }
}

function logApiDiagnostic(message: string): void {
  if (process.env.NODE_ENV !== 'test') {
    console.info(message);
  }
}

export class NetworkRequestError extends Error {
  constructor(message = 'Unable to reach server. Please check your internet connection.') {
    super(message);
    this.name = 'NetworkRequestError';
  }
}

export interface MobileApiDeps {
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  storage?: SecureTokenStorage;
}

export function createMobileApiClient(deps: MobileApiDeps = {}) {
  const baseUrl = (deps.baseUrl ?? mobileEnv.apiBaseUrl).replace(/\/+$/, '');
  const baseFetch: typeof fetch =
    deps.fetchImpl ?? ((...args) => globalThis.fetch(...args));
  const storage = deps.storage ?? secureTokenStorage;

  let inFlightRefresh: Promise<string | null> | null = null;
  let inFlightBootstrap: Promise<void> | null = null;

  function buildHeaders(): Record<string, string> {
    const token = useAuthStore.getState().accessToken;
    const headers: Record<string, string> = {
      'x-client-platform': 'mobile',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  async function refreshAccessTokenSingleFlight(): Promise<string | null> {
    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      const currentRefreshToken = await storage.getRefreshToken();
      if (!currentRefreshToken) {
        useAuthStore.getState().clearSession();
        return null;
      }

      const refreshUrl = `${baseUrl}${API_ROUTES.auth.refresh}`;
      const safeRefreshUrl = toSafeLogUrl(refreshUrl);
      let response: Response;
      try {
        logApiDiagnostic(`[PLS Mobile API] -> POST ${safeRefreshUrl}`);
        response = await baseFetch(refreshUrl, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'x-client-platform': 'mobile',
          },
          body: JSON.stringify({ refreshToken: currentRefreshToken }),
        });
        logApiDiagnostic(`[PLS Mobile API] <- POST ${safeRefreshUrl} ${response.status}`);
      } catch (err) {
        const errName = err instanceof Error ? err.name : 'Error';
        const errMessage = err instanceof Error ? err.message : String(err);
        logApiDiagnostic(`[PLS Mobile API] !! POST ${safeRefreshUrl} ${errName}: ${errMessage}`);
        // Preserve stored refresh token on transient network failures
        throw new NetworkRequestError();
      }

      if (!response.ok) {
        await storage.deleteRefreshToken();
        useAuthStore.getState().clearSession();
        return null;
      }

      const payload = (await response.json()) as RefreshResponse;
      const nextAccessToken = payload.data.accessToken;
      const rotatedRefreshToken = payload.data.refreshToken;

      if (rotatedRefreshToken) {
        await storage.setRefreshToken(rotatedRefreshToken);
      }

      useAuthStore.getState().setAccessToken(nextAccessToken);
      return nextAccessToken;
    })().finally(() => {
      inFlightRefresh = null;
    });

    return inFlightRefresh;
  }

  const authAwareFetch: typeof fetch = async (input, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const safeUrl = toSafeLogUrl(input);
    let response: Response;
    try {
      logApiDiagnostic(`[PLS Mobile API] -> ${method} ${safeUrl}`);
      response = await baseFetch(input, init);
      logApiDiagnostic(`[PLS Mobile API] <- ${method} ${safeUrl} ${response.status}`);
    } catch (err) {
      const errName = err instanceof Error ? err.name : 'Error';
      const errMessage = err instanceof Error ? err.message : String(err);
      logApiDiagnostic(`[PLS Mobile API] !! ${method} ${safeUrl} ${errName}: ${errMessage}`);
      throw new NetworkRequestError();
    }

    if (response.status !== 401 || isNonRetryableAuthRequest(input)) {
      return response;
    }

    const nextToken = await refreshAccessTokenSingleFlight();
    if (!nextToken) {
      return response;
    }

    const retryHeaders = new Headers(init?.headers);
    retryHeaders.set('Authorization', `Bearer ${nextToken}`);
    retryHeaders.set('x-client-platform', 'mobile');

    try {
      logApiDiagnostic(`[PLS Mobile API] -> ${method} ${safeUrl} (retry)`);
      const retryResponse = await baseFetch(input, {
        ...init,
        headers: retryHeaders,
      });
      logApiDiagnostic(`[PLS Mobile API] <- ${method} ${safeUrl} ${retryResponse.status} (retry)`);
      return retryResponse;
    } catch (err) {
      const errName = err instanceof Error ? err.name : 'Error';
      const errMessage = err instanceof Error ? err.message : String(err);
      logApiDiagnostic(`[PLS Mobile API] !! ${method} ${safeUrl} (retry) ${errName}: ${errMessage}`);
      throw new NetworkRequestError();
    }
  };

  const client = createApiClient({
    baseUrl,
    getHeaders: buildHeaders,
    fetchImpl: authAwareFetch,
  });

  async function bootstrapSession(): Promise<void> {
    if (inFlightBootstrap) {
      return inFlightBootstrap;
    }

    useAuthStore.getState().setStatus('checking');

    inFlightBootstrap = (async () => {
      try {
        const storedToken = await storage.getRefreshToken();
        if (!storedToken) {
          useAuthStore.getState().clearSession();
          return;
        }

        const nextToken = await refreshAccessTokenSingleFlight();
        if (!nextToken) {
          useAuthStore.getState().clearSession();
          return;
        }

        const meRes = await client.getMe();
        useAuthStore.getState().setSession(meRes.data, nextToken);
      } catch (err) {
        if (err instanceof NetworkRequestError) {
          useAuthStore.getState().setNetworkError(err.message);
          return;
        }
        if (err instanceof ApiClientError && err.statusCode === 401) {
          await storage.deleteRefreshToken();
          useAuthStore.getState().clearSession();
          return;
        }
        useAuthStore
          .getState()
          .setNetworkError('Unable to verify session. Please check your connection and retry.');
      } finally {
        inFlightBootstrap = null;
      }
    })();

    return inFlightBootstrap;
  }

  async function loginSession(input: LoginRequest) {
    const res = await client.login(input);
    if (res.data.refreshToken) {
      await storage.setRefreshToken(res.data.refreshToken);
    }
    useAuthStore.getState().setSession(res.data.user, res.data.accessToken);
    return res;
  }

  async function registerSession(input: RegisterRequest) {
    const res = await client.register(input);
    if (res.data.refreshToken) {
      await storage.setRefreshToken(res.data.refreshToken);
    }
    useAuthStore.getState().setSession(res.data.user, res.data.accessToken);
    return res;
  }

  async function logoutSession(): Promise<void> {
    try {
      const storedToken = await storage.getRefreshToken();
      await client.logout(storedToken ? { refreshToken: storedToken } : undefined);
    } catch {
      // Proceed with local cleanup even if network is unavailable
    } finally {
      await storage.deleteRefreshToken();
      useAuthStore.getState().clearSession();
      mobileQueryClient.clear();
    }
  }

  return {
    client,
    baseUrl,
    getHeaders: buildHeaders,
    refreshAccessToken: refreshAccessTokenSingleFlight,
    bootstrapSession,
    loginSession,
    registerSession,
    logoutSession,
  };
}

export const mobileApi = createMobileApiClient();
export const apiClient = mobileApi.client;
export const bootstrapMobileSession = mobileApi.bootstrapSession;
export const loginMobileSession = mobileApi.loginSession;
export const registerMobileSession = mobileApi.registerSession;
export const logoutMobileSession = mobileApi.logoutSession;
