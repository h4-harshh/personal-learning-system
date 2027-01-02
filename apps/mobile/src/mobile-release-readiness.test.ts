import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Task } from '@pls/shared-types';
import {
  createNoteSchema,
  createTaskSchema,
  userPreferencesSchema,
} from '@pls/shared-validation';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import { resolveMobileApiBaseUrl } from './config/env';
import {
  runOfflineMigrations,
  type SqlBindValue,
  type SqliteExecutor,
} from './features/offline/db/offline-db';
import {
  clearUserOfflineData,
  enqueueSyncOperation,
  getCachedEntities,
  listQueueItems,
  upsertCachedEntities,
} from './features/offline/db/offline-repository';
import { createMobileApiClient } from './lib/api';
import { resolveAuthRedirect } from './lib/auth-routing';
import { useAuthStore } from './store/auth';

function createSqliteExecutor(): SqliteExecutor {
  const db = new DatabaseSync(':memory:');
  return {
    execAsync: async (sql) => {
      db.exec(sql);
    },
    runAsync: async (sql, params: SqlBindValue[] = []) => {
      db.prepare(sql).run(...(params as SQLInputValue[]));
    },
    getFirstAsync: async <T,>(sql: string, params: SqlBindValue[] = []) => {
      const row = db.prepare(sql).get(...(params as SQLInputValue[]));
      return (row as T | undefined) ?? null;
    },
    getAllAsync: async <T,>(sql: string, params: SqlBindValue[] = []) => {
      return db.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
  };
}

function makeTask(id: string, userId: string, title: string): Task {
  return {
    id,
    userId,
    title,
    status: 'todo',
    priority: 'medium',
    startDate: null,
    dueDate: null,
    estimatedDurationMinutes: null,
    actualDurationMinutes: null,
    recurrence: null,
    completedAt: null,
    folderIds: [],
    tagIds: [],
    roadmapNodeIds: [],
    position: 0,
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
  };
}

describe('M5.6 Android Release Readiness', () => {
  it('enforces strict SQLite user isolation and safe per-user cleanup', async () => {
    const db = createSqliteExecutor();
    await runOfflineMigrations(db);

    await upsertCachedEntities(db, 'user-a', 'task', [makeTask('task-a', 'user-a', 'User A Task')]);
    await upsertCachedEntities(db, 'user-b', 'task', [makeTask('task-b', 'user-b', 'User B Task')]);
    await enqueueSyncOperation(db, {
      userId: 'user-a',
      entityType: 'task',
      operation: 'create',
      entityId: 'local-a-1',
      payload: { title: 'Queued A' },
    });
    await enqueueSyncOperation(db, {
      userId: 'user-b',
      entityType: 'task',
      operation: 'create',
      entityId: 'local-b-1',
      payload: { title: 'Queued B' },
    });

    const userATasks = await getCachedEntities<Task>(db, 'user-a', 'task');
    const userBTasks = await getCachedEntities<Task>(db, 'user-b', 'task');
    expect(userATasks.items.map((t) => t.id)).toEqual(['task-a']);
    expect(userBTasks.items.map((t) => t.id)).toEqual(['task-b']);

    await clearUserOfflineData(db, 'user-a');
    expect((await getCachedEntities<Task>(db, 'user-a', 'task')).items).toHaveLength(0);
    expect(await listQueueItems(db, 'user-a')).toHaveLength(0);
    expect((await getCachedEntities<Task>(db, 'user-b', 'task')).items).toHaveLength(1);
    expect(await listQueueItems(db, 'user-b')).toHaveLength(1);
  });

  it('clears local auth session and refresh token even when logout happens offline', async () => {
    let token: string | null = 'refresh-token-123';
    const storage = {
      getRefreshToken: vi.fn(async () => token),
      setRefreshToken: vi.fn(async (next: string) => {
        token = next;
        return true;
      }),
      deleteRefreshToken: vi.fn(async () => {
        token = null;
      }),
    };

    const failingFetch = vi.fn(async () => {
      throw new TypeError('Network request failed');
    });

    useAuthStore.getState().setSession(
      {
        id: 'user-1',
        name: 'Learner',
        email: 'learner@example.com',
        isActive: true,
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
        preferences: {
          timezone: 'UTC',
          theme: 'system',
          revisionIntervals: [1, 3, 7, 28, 90],
          dailySummaryEnabled: true,
          dailySummaryTime: '09:00',
          notificationsEnabled: true,
        },
      },
      'access-123',
    );

    const { logoutSession } = createMobileApiClient({
      baseUrl: 'https://pls-server-ffmx.onrender.com',
      fetchImpl: failingFetch as typeof fetch,
      storage,
    });

    await logoutSession();
    expect(token).toBeNull();
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('resolves production and development API URLs and rejects invalid schemes', () => {
    expect(resolveMobileApiBaseUrl(undefined, false)).toBe('https://pls-server-ffmx.onrender.com');
    expect(resolveMobileApiBaseUrl('http://10.0.2.2:4000/', true)).toBe('http://10.0.2.2:4000');
    expect(() => resolveMobileApiBaseUrl('ftp://example.com', false)).toThrow();
    expect(() => resolveMobileApiBaseUrl('not-a-url', false)).toThrow();
  });

  it('enforces navigation auth guards and shared form validation rules', () => {
    expect(resolveAuthRedirect('unauthenticated', ['(tabs)'])).toBe('/(auth)/login');
    expect(resolveAuthRedirect('authenticated', ['(auth)', 'login'])).toBe('/(tabs)');
    expect(resolveAuthRedirect('authenticated', ['(tabs)', 'tasks'])).toBeNull();

    expect(createTaskSchema.safeParse({ title: '' }).success).toBe(false);
    expect(
      createTaskSchema.safeParse({
        title: 'Valid Task',
        startDate: '2026-06-10T09:00:00.000Z',
        dueDate: '2026-06-09T09:00:00.000Z',
      }).success,
    ).toBe(false);
    expect(createTaskSchema.safeParse({ title: 'Valid Task' }).success).toBe(true);

    expect(createNoteSchema.safeParse({ title: 'Orphan Note', content: 'Hi' }).success).toBe(false);
    expect(
      createNoteSchema.safeParse({ title: 'Task Note', content: 'Hi', taskId: 'task-1' }).success,
    ).toBe(true);

    expect(userPreferencesSchema.shape.revisionIntervals.safeParse([1, 3, 7, 15, 30]).success).toBe(
      true,
    );
    expect(userPreferencesSchema.shape.revisionIntervals.safeParse([1, 3, 3]).success).toBe(false);
  });

  it('verifies Android app.json, eas.json profiles, and root Stack navigation configuration', () => {
    const appJson = JSON.parse(readFileSync(resolve(process.cwd(), 'app.json'), 'utf8')) as {
      expo: {
        version: string;
        android: { package: string; versionCode: number; permissions: string[] };
        plugins: unknown[];
      };
    };
    expect(appJson.expo.android.package).toBe('com.pls.mobile');
    expect(appJson.expo.android.versionCode).toBeGreaterThanOrEqual(1);
    expect(appJson.expo.android.permissions).toContain('POST_NOTIFICATIONS');

    const easJson = JSON.parse(readFileSync(resolve(process.cwd(), 'eas.json'), 'utf8')) as {
      build: Record<string, { env?: Record<string, string>; android?: { buildType?: string } }>;
    };
    for (const profile of ['development', 'preview', 'production']) {
      expect(easJson.build[profile]?.env?.EXPO_PUBLIC_API_BASE_URL).toBe(
        'https://pls-server-ffmx.onrender.com',
      );
    }
    expect(easJson.build.production?.android?.buildType).toBe('app-bundle');

    const rootLayout = readFileSync(resolve(process.cwd(), 'app/_layout.tsx'), 'utf8');
    expect(rootLayout).toContain('<Stack screenOptions={{ headerShown: false }} />');
    expect(rootLayout).not.toContain('<Slot />');
  });
});
