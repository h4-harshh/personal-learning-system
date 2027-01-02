import { ApiClientError } from '@pls/api-client';
import type { User, UserPreferences } from '@pls/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({
  useColorScheme: vi.fn(() => 'light'),
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import { parseRevisionIntervalsInput } from './features/revisions/utils/revision-helpers';
import {
  COMMON_IANA_TIMEZONES,
  filterTimeZones,
  isValidIanaTimeZone,
  validateDailySummaryTime,
  validateProfileName,
} from './features/settings/utils/settings-helpers';
import { createMobileApiClient } from './lib/api';
import { useAuthStore } from './store/auth';
import { DARK_PALETTE, LIGHT_PALETTE, resolveThemeMode } from './theme/colors';

function makeUser(prefOverrides: Partial<UserPreferences> = {}): User {
  return {
    id: 'user-1',
    name: 'Harsh',
    email: 'harsh@example.com',
    isActive: true,
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    preferences: {
      timezone: 'UTC',
      theme: 'system',
      revisionIntervals: [1, 3, 7, 28, 90],
      dailySummaryEnabled: false,
      dailySummaryTime: '09:00',
      notificationsEnabled: true,
      ...prefOverrides,
    },
  };
}

describe('M5.7 Mobile Settings and Account Parity', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  it('validates profile name and rejects invalid inputs', () => {
    expect(validateProfileName('  Harsh Vardhan  ')).toEqual({
      ok: true,
      name: 'Harsh Vardhan',
    });
    expect(validateProfileName('A').ok).toBe(false);
    expect(validateProfileName('   ').ok).toBe(false);
    expect(validateProfileName('X'.repeat(101)).ok).toBe(false);
  });

  it('validates and searches IANA timezones', () => {
    expect(isValidIanaTimeZone('Asia/Kolkata')).toBe(true);
    expect(isValidIanaTimeZone('UTC')).toBe(true);
    expect(isValidIanaTimeZone('Invalid/Zone_999')).toBe(false);
    expect(isValidIanaTimeZone('')).toBe(false);

    expect(filterTimeZones(COMMON_IANA_TIMEZONES, 'kolkata')).toEqual(['Asia/Kolkata']);
    expect(filterTimeZones(COMMON_IANA_TIMEZONES, '  ').length).toBe(
      COMMON_IANA_TIMEZONES.length,
    );
  });

  it('resolves theme preferences (system, light, dark) consistently', () => {
    expect(resolveThemeMode('dark', 'light')).toEqual({
      palette: DARK_PALETTE,
      isDark: true,
    });
    expect(resolveThemeMode('light', 'dark')).toEqual({
      palette: LIGHT_PALETTE,
      isDark: false,
    });
    expect(resolveThemeMode('system', 'dark')).toEqual({
      palette: DARK_PALETTE,
      isDark: true,
    });
    expect(resolveThemeMode('system', 'light')).toEqual({
      palette: LIGHT_PALETTE,
      isDark: false,
    });
  });

  it('validates daily summary time in HH:mm format', () => {
    expect(validateDailySummaryTime(' 08:30 ')).toEqual({ ok: true, time: '08:30' });
    expect(validateDailySummaryTime('23:59')).toEqual({ ok: true, time: '23:59' });
    expect(validateDailySummaryTime('9:00').ok).toBe(false);
    expect(validateDailySummaryTime('25:00').ok).toBe(false);
    expect(validateDailySummaryTime('12:60').ok).toBe(false);
  });

  it('updates profile, preferences, handles API failures, and restores preferences on restart', async () => {
    const initialUser = makeUser();
    useAuthStore.getState().setSession(initialUser, 'access-1');

    let persistedPrefs: UserPreferences = { ...initialUser.preferences };
    let persistedName = initialUser.name;
    let shouldFailNext = false;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();

      if (shouldFailNext) {
        shouldFailNext = false;
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'VALIDATION_ERROR', message: 'Invalid preference value' },
          }),
          { status: 400, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/v1/users/me') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as { name: string };
        persistedName = body.name;
        return new Response(
          JSON.stringify({
            success: true,
            data: { ...makeUser(persistedPrefs), name: persistedName },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/v1/users/preferences') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as Partial<UserPreferences>;
        persistedPrefs = { ...persistedPrefs, ...body };
        return new Response(JSON.stringify({ success: true, data: persistedPrefs }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      if (url.endsWith('/api/v1/auth/refresh') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            success: true,
            data: { accessToken: 'access-2', expiresIn: '15m', refreshToken: 'refresh-2' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      if (url.endsWith('/api/v1/auth/me') && init?.method === 'GET') {
        return new Response(
          JSON.stringify({
            success: true,
            data: { ...makeUser(persistedPrefs), name: persistedName },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }

      return new Response(JSON.stringify({ success: true, data: {} }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const storage = {
      getRefreshToken: vi.fn(async () => 'refresh-1'),
      setRefreshToken: vi.fn(async () => true),
      deleteRefreshToken: vi.fn(async () => undefined),
    };

    const { client, bootstrapSession } = createMobileApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: fetchMock as typeof fetch,
      storage,
    });

    // 1. Profile update
    const profileRes = await client.updateProfile({ name: 'Harsh Kumar' });
    expect(profileRes.data.name).toBe('Harsh Kumar');

    // 2. Partial preference updates preserve other fields
    await client.updatePreferences({ theme: 'dark' });
    await client.updatePreferences({ timezone: 'Asia/Kolkata' });
    await client.updatePreferences({ dailySummaryEnabled: true, dailySummaryTime: '08:15' });
    const revIntervals = parseRevisionIntervalsInput('1, 3, 7, 15, 30');
    expect(revIntervals.ok).toBe(true);
    if (revIntervals.ok) {
      await client.updatePreferences({ revisionIntervals: revIntervals.intervals });
    }

    // 3. API failure propagates cleanly without overwriting stored preferences
    shouldFailNext = true;
    await expect(client.updatePreferences({ timezone: 'Bad/Zone' })).rejects.toBeInstanceOf(
      ApiClientError,
    );

    // 4. App restart restores all saved preferences
    useAuthStore.getState().clearSession();
    await bootstrapSession();

    const restored = useAuthStore.getState().user;
    expect(restored?.name).toBe('Harsh Kumar');
    expect(restored?.preferences).toEqual({
      timezone: 'Asia/Kolkata',
      theme: 'dark',
      revisionIntervals: [1, 3, 7, 15, 30],
      dailySummaryEnabled: true,
      dailySummaryTime: '08:15',
      notificationsEnabled: true,
    });
  });
});
