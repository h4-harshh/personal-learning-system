import { createApiClient } from '@pls/api-client';
import { API_ROUTES } from '@pls/config';
import type { RefreshResponse } from '@pls/shared-types';
import { useAuthStore } from '../store/auth';
import { webEnv } from './env';

const NON_RETRYABLE_AUTH_PATHS = [
  API_ROUTES.auth.login,
  API_ROUTES.auth.register,
  API_ROUTES.auth.refresh,
  API_ROUTES.auth.logout,
];

function isNonRetryableAuthRequest(input: RequestInfo | URL): boolean {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  return NON_RETRYABLE_AUTH_PATHS.some((path) => url.includes(path));
}

function buildAuthHeaders(): Record<string, string> {
  const token = useAuthStore.getState().accessToken;
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

export function createWebApiClient(baseFetch: typeof fetch = (...args) => globalThis.fetch(...args)) {
  let inFlightRefresh: Promise<string | null> | null = null;
  let inFlightBootstrap: Promise<void> | null = null;

  async function refreshAccessTokenSingleFlight(): Promise<string | null> {
    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      try {
        const refreshUrl = `${webEnv.apiBaseUrl.replace(/\/+$/, '')}${API_ROUTES.auth.refresh}`;
        const response = await baseFetch(refreshUrl, {
          method: 'POST',
          credentials: 'include',
          headers: {
            Accept: 'application/json',
            'X-Requested-With': 'XMLHttpRequest',
          },
        });

        if (!response.ok) {
          useAuthStore.getState().clearSession();
          return null;
        }

        const payload = (await response.json()) as RefreshResponse;
        const nextToken = payload.data.accessToken;
        useAuthStore.getState().setAccessToken(nextToken);
        return nextToken;
      } catch {
        useAuthStore.getState().clearSession();
        return null;
      } finally {
        inFlightRefresh = null;
      }
    })();

    return inFlightRefresh;
  }

  const authAwareFetch: typeof fetch = async (input, init) => {
    const response = await baseFetch(input, init);
    if (response.status !== 401 || isNonRetryableAuthRequest(input)) {
      return response;
    }

    const nextToken = await refreshAccessTokenSingleFlight();
    if (!nextToken) {
      return response;
    }

    const retryHeaders = new Headers(init?.headers);
    retryHeaders.set('Authorization', `Bearer ${nextToken}`);

    return baseFetch(input, {
      ...init,
      headers: retryHeaders,
    });
  };

  const client = createApiClient({
    baseUrl: webEnv.apiBaseUrl,
    credentials: 'include',
    getHeaders: buildAuthHeaders,
    fetchImpl: authAwareFetch,
  });

  async function bootstrapSession(): Promise<void> {
    if (inFlightBootstrap) {
      return inFlightBootstrap;
    }

    const store = useAuthStore.getState();
    store.setStatus('checking');

    inFlightBootstrap = (async () => {
      try {
        const token = await refreshAccessTokenSingleFlight();
        if (!token) {
          useAuthStore.getState().clearSession();
          return;
        }

        const meRes = await client.getMe();
        useAuthStore.getState().setSession(meRes.data, token);
      } catch {
        useAuthStore.getState().clearSession();
      } finally {
        inFlightBootstrap = null;
      }
    })();

    return inFlightBootstrap;
  }

  async function logoutSession(): Promise<void> {
    try {
      await client.logout();
    } catch {
      // Clear local session even if network/revocation fails so UI never stays authenticated
    } finally {
      useAuthStore.getState().clearSession();
    }
  }

  return {
    client,
    bootstrapSession,
    logoutSession,
  };
}

const defaultWebApi = createWebApiClient();

export const apiClient = defaultWebApi.client;
export const bootstrapAuthSession = defaultWebApi.bootstrapSession;
export const logoutAuthSession = defaultWebApi.logoutSession;
