import { API_ROUTES } from '@pls/config';
import type { User } from '@pls/shared-types';
import { loginSchema, registerSchema } from '@pls/shared-validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const secureStoreMocks = vi.hoisted(() => ({
  getItemAsync: vi.fn(),
  setItemAsync: vi.fn(),
  deleteItemAsync: vi.fn(),
}));

vi.mock('expo-secure-store', () => secureStoreMocks);

import { resolveMobileApiBaseUrl } from './config/env';
import { createMobileApiClient, NetworkRequestError } from './lib/api';
import { resolveAuthRedirect } from './lib/auth-routing';
import { mobileQueryClient } from './lib/query-client';
import { secureTokenStorage, type SecureTokenStorage } from './lib/secure-storage';
import { useAuthStore } from './store/auth';

const mockUser: User = {
  id: 'user-mobile-1',
  name: 'Mobile Learner',
  email: 'mobile@example.com',
  isActive: true,
  preferences: {
    timezone: 'UTC',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 28, 90],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function createMemorySecureStorage(initial: string | null = null): SecureTokenStorage {
  let token = initial;
  return {
    getRefreshToken: vi.fn(async () => token),
    setRefreshToken: vi.fn(async (next: string) => {
      token = next;
      return true;
    }),
    deleteRefreshToken: vi.fn(async () => {
      token = null;
    }),
  };
}

describe('Mobile Foundation & Native Authentication (Milestone 5.1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: null,
      accessToken: null,
      status: 'idle',
      bootstrapError: null,
    });
    mobileQueryClient.clear();
  });

  describe('Environment configuration', () => {
    it('uses Render URL in production, emulator URL in dev, and rejects invalid URLs', () => {
      expect(resolveMobileApiBaseUrl(undefined, false)).toBe(
        'https://pls-server-ffmx.onrender.com',
      );
      expect(resolveMobileApiBaseUrl(undefined, true)).toBe('http://10.0.2.2:4000');
      expect(resolveMobileApiBaseUrl('https://custom.example.com/', false)).toBe(
        'https://custom.example.com',
      );
      expect(() => resolveMobileApiBaseUrl('not-a-url', false)).toThrow(
        /Invalid EXPO_PUBLIC_API_BASE_URL/,
      );
      expect(() => resolveMobileApiBaseUrl('ftp://example.com', false)).toThrow(
        /http or https/,
      );
    });
  });

  describe('SecureStore wrapper', () => {
    it('stores, retrieves, deletes refresh tokens and handles SecureStore failures safely', async () => {
      secureStoreMocks.setItemAsync.mockResolvedValueOnce(undefined);
      secureStoreMocks.getItemAsync.mockResolvedValueOnce('rt-123');
      secureStoreMocks.deleteItemAsync.mockResolvedValueOnce(undefined);

      expect(await secureTokenStorage.setRefreshToken('rt-123')).toBe(true);
      expect(await secureTokenStorage.getRefreshToken()).toBe('rt-123');
      await secureTokenStorage.deleteRefreshToken();

      expect(secureStoreMocks.setItemAsync).toHaveBeenCalledWith(
        'pls_mobile_refresh_token',
        'rt-123',
      );
      expect(secureStoreMocks.deleteItemAsync).toHaveBeenCalledWith('pls_mobile_refresh_token');

      secureStoreMocks.getItemAsync.mockRejectedValueOnce(new Error('Keystore locked'));
      secureStoreMocks.setItemAsync.mockRejectedValueOnce(new Error('Keystore locked'));
      expect(await secureTokenStorage.getRefreshToken()).toBeNull();
      expect(await secureTokenStorage.setRefreshToken('rt-fail')).toBe(false);
    });
  });

  describe('Validation schemas', () => {
    it('validates login and registration inputs using shared Zod rules', () => {
      expect(loginSchema.safeParse({ email: 'bad', password: '' }).success).toBe(false);
      expect(
        registerSchema.safeParse({
          name: 'A',
          email: 'valid@example.com',
          password: 'weak',
        }).success,
      ).toBe(false);
      expect(
        registerSchema.safeParse({
          name: 'Alex Learner',
          email: 'valid@example.com',
          password: 'Password123',
        }).success,
      ).toBe(true);
    });
  });

  describe('Native API client, login, refresh rotation, and logout', () => {
    it('sends x-client-platform: mobile on login and stores refreshToken in SecureStore', async () => {
      const storage = createMemorySecureStorage();
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        makeJsonResponse({
          success: true,
          data: {
            user: mockUser,
            accessToken: 'at-1',
            refreshToken: 'rt-1',
            expiresIn: '15m',
          },
        }),
      );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
        storage,
      });

      await mobileApi.loginSession({ email: 'mobile@example.com', password: 'Password123' });

      expect(fetchMock).toHaveBeenCalledWith(
        `https://pls-server-ffmx.onrender.com${API_ROUTES.auth.login}`,
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'x-client-platform': 'mobile',
          }),
        }),
      );
      expect(storage.setRefreshToken).toHaveBeenCalledWith('rt-1');
      expect(useAuthStore.getState()).toMatchObject({
        status: 'authenticated',
        accessToken: 'at-1',
        user: mockUser,
      });
    });

    it('restores session on bootstrap and rotates refresh token', async () => {
      const storage = createMemorySecureStorage('rt-old');
      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          makeJsonResponse({
            success: true,
            data: { accessToken: 'at-new', refreshToken: 'rt-rotated', expiresIn: '15m' },
          }),
        )
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: mockUser }));

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
        storage,
      });

      await Promise.all([mobileApi.bootstrapSession(), mobileApi.bootstrapSession()]);

      // Single-flight bootstrap triggers only 1 refresh + 1 /me call
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(storage.setRefreshToken).toHaveBeenCalledWith('rt-rotated');
      expect(useAuthStore.getState()).toMatchObject({
        status: 'authenticated',
        accessToken: 'at-new',
        user: mockUser,
      });
    });

    it('preserves stored refresh token and enters network_error on transient network failure', async () => {
      const storage = createMemorySecureStorage('rt-keep');
      const fetchMock = vi.fn<typeof fetch>().mockRejectedValueOnce(new TypeError('Network fail'));

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
        storage,
      });

      await mobileApi.bootstrapSession();

      expect(storage.deleteRefreshToken).not.toHaveBeenCalled();
      expect(useAuthStore.getState().status).toBe('network_error');
      expect(useAuthStore.getState().bootstrapError).toContain('Unable to reach server');
    });

    it('coalesces simultaneous 401 responses into a single refresh-token rotation and retries once', async () => {
      const storage = createMemorySecureStorage('rt-1');
      useAuthStore.getState().setSession(mockUser, 'at-expired');

      let refreshCount = 0;
      const fetchMock = vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        if (url.includes(API_ROUTES.auth.refresh)) {
          refreshCount += 1;
          return makeJsonResponse({
            success: true,
            data: { accessToken: 'at-fresh', refreshToken: 'rt-2', expiresIn: '15m' },
          });
        }
        const headers = new Headers(init?.headers);
        if (headers.get('Authorization') === 'Bearer at-expired') {
          return makeJsonResponse(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } },
            401,
          );
        }
        return makeJsonResponse({ success: true, data: mockUser });
      });

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
        storage,
      });

      const [r1, r2] = await Promise.all([mobileApi.client.getMe(), mobileApi.client.getMe()]);

      expect(refreshCount).toBe(1);
      expect(r1.data.id).toBe(mockUser.id);
      expect(r2.data.id).toBe(mockUser.id);
      expect(storage.setRefreshToken).toHaveBeenCalledWith('rt-2');
      expect(useAuthStore.getState().accessToken).toBe('at-fresh');
    });

    it('clears SecureStore and session when refresh fails with 401', async () => {
      const storage = createMemorySecureStorage('rt-revoked');
      useAuthStore.getState().setSession(mockUser, 'at-expired');

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          makeJsonResponse(
            { success: false, error: { code: 'UNAUTHORIZED', message: 'Expired' } },
            401,
          ),
        )
        .mockResolvedValueOnce(
          makeJsonResponse(
            { success: false, error: { code: 'INVALID_REFRESH', message: 'Revoked' } },
            401,
          ),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
        storage,
      });

      await expect(mobileApi.client.getMe()).rejects.toThrow();
      expect(storage.deleteRefreshToken).toHaveBeenCalledTimes(1);
      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().accessToken).toBeNull();
    });

    it('clears SecureStore, auth store, and query cache on logout even if network fails', async () => {
      const storage = createMemorySecureStorage('rt-active');
      useAuthStore.getState().setSession(mockUser, 'at-active');
      mobileQueryClient.setQueryData(['test-key'], { ok: true });

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new NetworkRequestError('Offline'));

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
        storage,
      });

      await mobileApi.logoutSession();

      expect(storage.deleteRefreshToken).toHaveBeenCalledTimes(1);
      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().accessToken).toBeNull();
      expect(mobileQueryClient.getQueryData(['test-key'])).toBeUndefined();
    });
  });

  describe('Route guards', () => {
    it('redirects unauthenticated users to login and authenticated users away from auth routes', () => {
      expect(resolveAuthRedirect('idle', [])).toBeNull();
      expect(resolveAuthRedirect('checking', ['(tabs)'])).toBeNull();
      expect(resolveAuthRedirect('network_error', ['(tabs)'])).toBeNull();

      expect(resolveAuthRedirect('unauthenticated', ['(tabs)'])).toBe('/(auth)/login');
      expect(resolveAuthRedirect('unauthenticated', ['(auth)', 'login'])).toBeNull();

      expect(resolveAuthRedirect('authenticated', ['(auth)', 'login'])).toBe('/(tabs)');
      expect(resolveAuthRedirect('authenticated', [])).toBe('/(tabs)');
      expect(resolveAuthRedirect('authenticated', ['(tabs)'])).toBeNull();
    });
  });
});
