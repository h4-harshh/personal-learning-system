import { ApiClientError } from '@pls/api-client';
import { API_ROUTES } from '@pls/config';
import type { User } from '@pls/shared-types';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthGuard } from './components/auth/AuthGuard';
import { GuestGuard } from './components/auth/GuestGuard';
import { apiClient, createWebApiClient } from './lib/api';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { useAuthStore } from './store/auth';

const mockUser: User = {
  id: 'user-1',
  name: 'Alex Learner',
  email: 'alex@example.com',
  isActive: true,
  preferences: {
    timezone: 'UTC',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 15, 30],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Web Authentication Integration (Milestone 4.2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.setState({ user: null, accessToken: null, status: 'idle' });
  });

  describe('Registration', () => {
    it('validates fields and handles successful registration', async () => {
      const registerSpy = vi.spyOn(apiClient, 'register').mockResolvedValue({
        success: true,
        data: {
          user: mockUser,
          accessToken: 'new-access-token',
          expiresIn: '15m',
        },
      });

      render(
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/dashboard" element={<div>Dashboard View</div>} />
          </Routes>
        </MemoryRouter>,
      );

      // Submit with mismatched passwords -> client validation error, no API call
      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Alex Learner' } });
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
      fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
      fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Different123' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

      expect(await screen.findByText('Passwords do not match')).toBeInTheDocument();
      expect(registerSpy).not.toHaveBeenCalled();

      // Fix confirm password -> submits and establishes in-memory session
      fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

      expect(await screen.findByText('Dashboard View')).toBeInTheDocument();
      expect(useAuthStore.getState().accessToken).toBe('new-access-token');
      expect(useAuthStore.getState().user?.email).toBe('alex@example.com');
    });

    it('surfaces duplicate email error from backend', async () => {
      vi.spyOn(apiClient, 'register').mockRejectedValue(
        new ApiClientError(409, {
          code: 'EMAIL_ALREADY_EXISTS',
          message: 'An account with this email already exists',
        }),
      );

      render(
        <MemoryRouter initialEntries={['/register']}>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
          </Routes>
        </MemoryRouter>,
      );

      fireEvent.change(screen.getByLabelText('Full name'), { target: { value: 'Alex Learner' } });
      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
      fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Password123' } });
      fireEvent.change(screen.getByLabelText('Confirm password'), { target: { value: 'Password123' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

      expect(
        await screen.findByText('An account with this email already exists'),
      ).toBeInTheDocument();
    });
  });

  describe('Login', () => {
    it('supports password visibility toggle, invalid credentials, and successful login', async () => {
      const loginSpy = vi
        .spyOn(apiClient, 'login')
        .mockRejectedValueOnce(
          new ApiClientError(401, {
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          }),
        )
        .mockResolvedValueOnce({
          success: true,
          data: {
            user: mockUser,
            accessToken: 'login-access-token',
            expiresIn: '15m',
          },
        });

      render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/dashboard" element={<div>Dashboard View</div>} />
          </Routes>
        </MemoryRouter>,
      );

      const passwordInput = screen.getByLabelText('Password') as HTMLInputElement;
      expect(passwordInput.type).toBe('password');
      fireEvent.click(screen.getByRole('button', { name: 'Show password' }));
      expect(passwordInput.type).toBe('text');

      fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'alex@example.com' } });
      fireEvent.change(passwordInput, { target: { value: 'WrongPass1' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

      expect(await screen.findByText('Invalid email or password')).toBeInTheDocument();

      fireEvent.change(passwordInput, { target: { value: 'Password123' } });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

      expect(await screen.findByText('Dashboard View')).toBeInTheDocument();
      expect(loginSpy).toHaveBeenCalledTimes(2);
      expect(useAuthStore.getState().accessToken).toBe('login-access-token');
    });
  });

  describe('Session Restoration, Single-Flight Refresh & Logout', () => {
    it('restores session via refresh cookie + /auth/me', async () => {
      const mockFetch = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.endsWith(API_ROUTES.auth.refresh)) {
          return jsonResponse({
            success: true,
            data: { accessToken: 'restored-token', expiresIn: '15m' },
          });
        }
        if (url.endsWith(API_ROUTES.auth.me)) {
          return jsonResponse({ success: true, data: mockUser });
        }
        return jsonResponse({}, 404);
      });

      const { bootstrapSession } = createWebApiClient(mockFetch);
      await Promise.all([bootstrapSession(), bootstrapSession()]);

      expect(mockFetch).toHaveBeenCalledTimes(2);
      expect(useAuthStore.getState().status).toBe('authenticated');
      expect(useAuthStore.getState().accessToken).toBe('restored-token');
      expect(useAuthStore.getState().user?.id).toBe('user-1');
    });

    it('clears session when bootstrap refresh fails', async () => {
      const mockFetch = vi.fn<typeof fetch>(async () =>
        jsonResponse({ success: false, error: { code: 'REFRESH_TOKEN_MISSING', message: 'Missing' } }, 401),
      );

      const { bootstrapSession } = createWebApiClient(mockFetch);
      await bootstrapSession();

      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().accessToken).toBeNull();
    });

    it('deduplicates concurrent 401 refreshes into a single refresh request and retries originals', async () => {
      useAuthStore.getState().setSession(mockUser, 'expired-token');

      let refreshCount = 0;
      const mockFetch = vi.fn<typeof fetch>(async (input, init) => {
        const url = String(input);
        const headers = new Headers(init?.headers);

        if (url.endsWith(API_ROUTES.auth.refresh)) {
          refreshCount += 1;
          return jsonResponse({
            success: true,
            data: { accessToken: 'fresh-token', expiresIn: '15m' },
          });
        }

        if (headers.get('Authorization') === 'Bearer expired-token') {
          return jsonResponse(
            { success: false, error: { code: 'TOKEN_EXPIRED', message: 'Expired' } },
            401,
          );
        }

        expect(headers.get('Authorization')).toBe('Bearer fresh-token');
        return jsonResponse({ success: true, data: mockUser });
      });

      const { client } = createWebApiClient(mockFetch);
      const results = await Promise.all([
        client.getProfile(),
        client.getProfile(),
        client.getProfile(),
      ]);

      expect(refreshCount).toBe(1);
      expect(results).toHaveLength(3);
      expect(useAuthStore.getState().accessToken).toBe('fresh-token');
    });

    it('clears session when refresh fails on 401 and clears state on logout network failure', async () => {
      useAuthStore.getState().setSession(mockUser, 'expired-token');

      const mockFetchFailRefresh = vi.fn<typeof fetch>(async (input) => {
        const url = String(input);
        if (url.endsWith(API_ROUTES.auth.refresh)) {
          return jsonResponse(
            { success: false, error: { code: 'REFRESH_TOKEN_EXPIRED', message: 'Expired' } },
            401,
          );
        }
        return jsonResponse(
          { success: false, error: { code: 'TOKEN_EXPIRED', message: 'Expired' } },
          401,
        );
      });

      const api1 = createWebApiClient(mockFetchFailRefresh);
      await expect(api1.client.getProfile()).rejects.toBeInstanceOf(ApiClientError);
      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().accessToken).toBeNull();

      useAuthStore.getState().setSession(mockUser, 'valid-token');
      const mockFetchNetworkFail = vi.fn<typeof fetch>(async () => {
        throw new Error('Network down');
      });
      const api2 = createWebApiClient(mockFetchNetworkFail);
      await api2.logoutSession();

      expect(useAuthStore.getState().status).toBe('unauthenticated');
      expect(useAuthStore.getState().user).toBeNull();
    });
  });

  describe('Route Protection', () => {
    it('redirects authenticated users away from /login and /register', async () => {
      useAuthStore.getState().setSession(mockUser, 'valid-token');

      render(
        <MemoryRouter initialEntries={['/login']}>
          <Routes>
            <Route element={<GuestGuard />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>
            <Route element={<AuthGuard />}>
              <Route path="/dashboard" element={<div>Protected Dashboard</div>} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Protected Dashboard')).toBeInTheDocument();
      });
    });

    it('redirects unauthenticated users from protected routes to /login', async () => {
      useAuthStore.setState({ user: null, accessToken: null, status: 'unauthenticated' });

      render(
        <MemoryRouter initialEntries={['/tasks']}>
          <Routes>
            <Route element={<GuestGuard />}>
              <Route path="/login" element={<div>Login View</div>} />
            </Route>
            <Route element={<AuthGuard />}>
              <Route path="/tasks" element={<div>Protected Tasks</div>} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );

      await waitFor(() => {
        expect(screen.getByText('Login View')).toBeInTheDocument();
      });
    });
  });
});
