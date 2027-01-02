import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { ApiClientError } from '@pls/api-client';
import type { Revision, Task } from '@pls/shared-types';
import { rescheduleRevisionSchema } from '@pls/shared-validation';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

vi.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: vi.fn(),
  getPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
  requestPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
  setNotificationChannelAsync: vi.fn(async () => undefined),
  getAllScheduledNotificationsAsync: vi.fn(async () => []),
  cancelScheduledNotificationAsync: vi.fn(async () => undefined),
  scheduleNotificationAsync: vi.fn(async () => 'notif-1'),
}));

vi.mock('react-native', () => ({
  Platform: { OS: 'android' },
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import {
  cancelRevisionNotification,
  syncRevisionNotifications,
  type NotificationsAdapter,
} from './features/notifications/revision-notifications';
import {
  runOfflineMigrations,
  type SqlBindValue,
  type SqliteExecutor,
} from './features/offline/db/offline-db';
import { getCachedEntities, upsertCachedEntities } from './features/offline/db/offline-repository';
import { filterTasksOffline } from './features/offline/hooks/offline-query-helpers';
import { filterRevisionsOffline } from './features/revisions/hooks/useRevisions';
import { createMobileApiClient } from './lib/api';
import {
  buildDueDateIsoForDateKey,
  getVisibleCalendarRange,
  groupRevisionsByDateKey,
  groupTasksByDateKey,
} from './utils/calendar-dates';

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

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    userId: 'user-1',
    title: 'Calendar Task',
    status: 'todo',
    priority: 'medium',
    startDate: null,
    dueDate: '2026-06-15T20:00:00.000Z',
    estimatedDurationMinutes: null,
    actualDurationMinutes: null,
    recurrence: null,
    completedAt: null,
    folderIds: [],
    tagIds: [],
    roadmapNodeIds: [],
    position: 0,
    createdAt: '2026-06-01T00:00:00.000Z',
    updatedAt: '2026-06-01T00:00:00.000Z',
    ...overrides,
  };
}

function makeRevision(overrides: Partial<Revision> = {}): Revision {
  return {
    id: 'rev-1',
    userId: 'user-1',
    sourceType: 'task',
    taskId: 'task-1',
    roadmapNodeId: null,
    sourceTitle: 'Binary Trees',
    revisionNumber: 2,
    intervalDays: 3,
    scheduledDate: '2026-06-15T20:00:00.000Z',
    status: 'pending',
    completedAt: null,
    scheduleFinished: false,
    intervalsSnapshot: [1, 3, 7, 28, 90],
    taskPriority: 'high',
    createdAt: '2026-06-12T00:00:00.000Z',
    updatedAt: '2026-06-12T00:00:00.000Z',
    ...overrides,
  };
}

describe('M5.9 Calendar Revisions Integration', () => {
  it('groups tasks and revisions by timezone-aware dateKey without duplicates', () => {
    const task = makeTask({ id: 't1', dueDate: '2026-06-15T20:00:00.000Z' });
    const rev = makeRevision({ id: 'r1', scheduledDate: '2026-06-15T20:00:00.000Z' });

    const kolkataTasks = groupTasksByDateKey([task, task], 'Asia/Kolkata');
    const kolkataRevs = groupRevisionsByDateKey([rev, rev], 'Asia/Kolkata');
    expect(kolkataTasks.get('2026-06-16')).toHaveLength(1);
    expect(kolkataRevs.get('2026-06-16')).toHaveLength(1);

    const nyTasks = groupTasksByDateKey([task], 'America/New_York');
    const nyRevs = groupRevisionsByDateKey([rev], 'America/New_York');
    expect(nyTasks.get('2026-06-15')).toHaveLength(1);
    expect(nyRevs.get('2026-06-15')).toHaveLength(1);

    const dayRange = getVisibleCalendarRange('day', '2026-06-16', 'Asia/Kolkata');
    expect(dayRange.startIso).toBe('2026-06-15T18:30:00.000Z');
    expect(dayRange.endIso).toBe('2026-06-16T18:29:59.999Z');
  });

  it('validates revision rescheduling and preserves API error semantics', async () => {
    const targetIso = buildDueDateIsoForDateKey('2026-06-22', 'Asia/Kolkata', '2026-06-16T09:00:00.000Z');
    expect(rescheduleRevisionSchema.safeParse({ scheduledDate: targetIso }).success).toBe(true);
    expect(rescheduleRevisionSchema.safeParse({ snoozeDays: 0 }).success).toBe(false);

    let failNext = false;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (failNext) {
        failNext = false;
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'SERVER_ERROR', message: 'Unable to reschedule' },
          }),
          { status: 500, headers: { 'Content-Type': 'application/json' } },
        );
      }
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('/complete')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              completedRevision: makeRevision({ status: 'completed' }),
              nextRevision: makeRevision({
                id: 'rev-next',
                revisionNumber: 3,
                intervalDays: 7,
                scheduledDate: '2026-06-20T09:00:00.000Z',
              }),
              scheduleFinished: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: makeRevision({ scheduledDate: targetIso }),
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    });

    const { client } = createMobileApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: fetchMock as typeof fetch,
    });

    const completed = await client.completeRevision('rev-1');
    expect(completed.data.nextRevision?.revisionNumber).toBe(3);

    const rescheduled = await client.rescheduleRevision('rev-1', { scheduledDate: targetIso });
    expect(rescheduled.data.scheduledDate).toBe(targetIso);

    failNext = true;
    await expect(
      client.rescheduleRevision('rev-1', { snoozeDays: 3 }),
    ).rejects.toBeInstanceOf(ApiClientError);
  });

  it('cancels and reschedules local notifications after calendar revision actions', async () => {
    const scheduled = new Map<string, Date>();
    const adapter: NotificationsAdapter = {
      platformOs: 'android',
      getPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
      requestPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
      setNotificationChannelAsync: vi.fn(async () => undefined),
      getAllScheduledNotificationsAsync: vi.fn(async () =>
        Array.from(scheduled.keys()).map((identifier) => ({ identifier })),
      ),
      cancelScheduledNotificationAsync: vi.fn(async (id) => {
        scheduled.delete(id);
      }),
      scheduleNotificationAsync: vi.fn(async (req) => {
        const id = req.identifier ?? 'id';
        const trig = req.trigger as { date?: Date } | null;
        if (trig?.date) scheduled.set(id, trig.date);
        return id;
      }),
    };

    const now = new Date('2026-06-15T10:00:00.000Z');
    await syncRevisionNotifications({
      revisions: [makeRevision({ id: 'rev-1', scheduledDate: '2026-06-16T09:00:00.000Z' })],
      notificationsEnabled: true,
      timeZone: 'UTC',
      now,
      adapter,
    });
    expect(scheduled.has('pls-revision-rev-1')).toBe(true);

    await cancelRevisionNotification('rev-1', adapter);
    expect(scheduled.has('pls-revision-rev-1')).toBe(false);

    await syncRevisionNotifications({
      revisions: [makeRevision({ id: 'rev-next', scheduledDate: '2026-06-22T09:00:00.000Z' })],
      notificationsEnabled: true,
      timeZone: 'UTC',
      now,
      adapter,
    });
    expect(scheduled.get('pls-revision-rev-next')?.toISOString()).toBe('2026-06-22T09:00:00.000Z');
  });

  it('serves cached calendar tasks and revisions offline across visible ranges', async () => {
    const db = createSqliteExecutor();
    await runOfflineMigrations(db);

    await upsertCachedEntities(db, 'user-1', 'task', [
      makeTask({ id: 't-cal', dueDate: '2026-06-16T10:00:00.000Z' }),
    ]);
    await upsertCachedEntities(db, 'user-1', 'revision', [
      makeRevision({ id: 'r-cal', scheduledDate: '2026-06-16T09:00:00.000Z' }),
    ]);

    const range = getVisibleCalendarRange('week', '2026-06-16', 'UTC');
    const cachedTasks = await getCachedEntities<Task>(db, 'user-1', 'task');
    const cachedRevs = await getCachedEntities<Revision>(db, 'user-1', 'revision');

    expect(
      filterTasksOffline(cachedTasks.items, {
        dueAfter: range.startIso,
        dueBefore: range.endIso,
      }).items.map((t) => t.id),
    ).toEqual(['t-cal']);

    expect(
      filterRevisionsOffline(cachedRevs.items, {
        status: 'pending',
        dueAfter: range.startIso,
        dueBefore: range.endIso,
      }).items.map((r) => r.id),
    ).toEqual(['r-cal']);
  });
});
