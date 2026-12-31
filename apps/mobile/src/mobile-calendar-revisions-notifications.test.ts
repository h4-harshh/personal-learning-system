import type { Revision, Task, UserPreferences } from '@pls/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: vi.fn(),
  getPermissionsAsync: vi.fn(),
  requestPermissionsAsync: vi.fn(),
  setNotificationChannelAsync: vi.fn(),
  getAllScheduledNotificationsAsync: vi.fn(),
  cancelScheduledNotificationAsync: vi.fn(),
  scheduleNotificationAsync: vi.fn(),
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
  extractNotificationTarget,
  requestRevisionNotificationPermission,
  syncRevisionNotifications,
  type NotificationsAdapter,
} from './features/notifications/revision-notifications';
import {
  filterRevisionsByTab,
  getRevisionTotalSteps,
  parseRevisionIntervalsInput,
} from './features/revisions/utils/revision-helpers';
import { createMobileApiClient } from './lib/api';
import { useAuthStore } from './store/auth';
import {
  buildDueDateIsoForDateKey,
  buildMonthGrid,
  buildWeekDays,
  formatCalendarHeaderTitle,
  getCalendarDateKey,
  getZonedDayRangeIso,
  groupTasksByDateKey,
  shiftDateKey,
  shiftMonth,
} from './utils/calendar-dates';

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    userId: 'user-1',
    title: 'Sample Task',
    status: 'todo',
    priority: 'medium',
    startDate: null,
    dueDate: '2026-06-15T18:00:00.000Z',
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
    sourceTitle: 'Binary Search',
    revisionNumber: 1,
    intervalDays: 1,
    scheduledDate: '2026-06-16T09:00:00.000Z',
    status: 'pending',
    completedAt: null,
    scheduleFinished: false,
    intervalsSnapshot: [1, 3, 7, 28, 90],
    taskPriority: 'high',
    createdAt: '2026-06-15T09:00:00.000Z',
    updatedAt: '2026-06-15T09:00:00.000Z',
    ...overrides,
  };
}

function createMockAdapter(
  overrides: Partial<NotificationsAdapter> = {},
): {
  adapter: NotificationsAdapter;
  scheduled: Map<string, { triggerDate: Date; title?: string }>;
} {
  const scheduled = new Map<string, { triggerDate: Date; title?: string }>();
  const adapter: NotificationsAdapter = {
    platformOs: 'android',
    getPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
    requestPermissionsAsync: vi.fn(async () => ({ status: 'granted' })),
    setNotificationChannelAsync: vi.fn(async () => undefined),
    getAllScheduledNotificationsAsync: vi.fn(async () =>
      Array.from(scheduled.keys()).map((identifier) => ({ identifier })),
    ),
    cancelScheduledNotificationAsync: vi.fn(async (identifier: string) => {
      scheduled.delete(identifier);
    }),
    scheduleNotificationAsync: vi.fn(async (req) => {
      const id = req.identifier ?? `gen-${scheduled.size}`;
      const trig = req.trigger as { date?: Date } | null;
      scheduled.set(id, {
        triggerDate: trig?.date instanceof Date ? trig.date : new Date(),
        title: req.content.title ?? undefined,
      });
      return id;
    }),
    ...overrides,
  };
  return { adapter, scheduled };
}

describe('Mobile Calendar helpers (Milestone 5.4)', () => {
  it('places tasks on the correct calendar date across timezone boundaries', () => {
    // 2026-06-15T20:00:00Z is 2026-06-16 01:30 in Asia/Kolkata (+05:30)
    // and 2026-06-15 16:00 in America/New_York (-04:00).
    const task = makeTask({ dueDate: '2026-06-15T20:00:00.000Z' });
    expect(getCalendarDateKey(task.dueDate!, 'Asia/Kolkata')).toBe('2026-06-16');
    expect(getCalendarDateKey(task.dueDate!, 'America/New_York')).toBe('2026-06-15');

    const groupedKolkata = groupTasksByDateKey([task], 'Asia/Kolkata');
    expect(groupedKolkata.get('2026-06-16')).toHaveLength(1);
    expect(groupedKolkata.get('2026-06-15')).toBeUndefined();

    const range = getZonedDayRangeIso('2026-06-16', 'Asia/Kolkata');
    expect(range.startIso).toBe('2026-06-15T18:30:00.000Z');
    expect(range.endIso).toBe('2026-06-16T18:29:59.999Z');

    const builtIso = buildDueDateIsoForDateKey('2026-06-16', 'Asia/Kolkata');
    expect(getCalendarDateKey(builtIso, 'Asia/Kolkata')).toBe('2026-06-16');
  });

  it('builds month/week grids and shifts dates/months without off-by-one errors', () => {
    const grid = buildMonthGrid('2026-02-15');
    expect(grid).toHaveLength(42);
    expect(grid[0]!.dateKey).toBe('2026-02-01'); // Feb 1, 2026 is Sunday
    expect(grid.filter((c) => c.inCurrentMonth)).toHaveLength(28);

    const week = buildWeekDays('2026-06-17'); // Wednesday
    expect(week).toHaveLength(7);
    expect(week[0]!.dateKey).toBe('2026-06-14');
    expect(week[6]!.dateKey).toBe('2026-06-20');

    expect(shiftDateKey('2026-06-14', 7)).toBe('2026-06-21');
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
    expect(formatCalendarHeaderTitle('month', '2026-06-15')).toBe('June 2026');
  });
});

describe('Mobile Revisions & Preferences (Milestone 5.4)', () => {
  beforeEach(() => {
    useAuthStore.getState().clearSession();
  });

  it('partitions revisions into Today, Overdue, Upcoming, Completed, and All tabs', () => {
    const now = new Date('2026-06-16T12:00:00.000Z');
    const overdue = makeRevision({
      id: 'rev-overdue',
      scheduledDate: '2026-06-15T10:00:00.000Z',
    });
    const today = makeRevision({
      id: 'rev-today',
      scheduledDate: '2026-06-16T09:00:00.000Z',
    });
    const upcoming = makeRevision({
      id: 'rev-upcoming',
      scheduledDate: '2026-06-20T09:00:00.000Z',
    });
    const completed = makeRevision({
      id: 'rev-completed',
      status: 'completed',
      scheduledDate: '2026-06-16T08:00:00.000Z',
      completedAt: '2026-06-16T08:30:00.000Z',
      intervalsSnapshot: [1, 3, 7],
    });

    const all = [overdue, today, upcoming, completed];
    expect(filterRevisionsByTab(all, 'today', 'UTC', now).map((r) => r.id)).toEqual(['rev-today']);
    expect(filterRevisionsByTab(all, 'overdue', 'UTC', now).map((r) => r.id)).toEqual(['rev-overdue']);
    expect(filterRevisionsByTab(all, 'upcoming', 'UTC', now).map((r) => r.id)).toEqual(['rev-upcoming']);
    expect(filterRevisionsByTab(all, 'completed', 'UTC', now).map((r) => r.id)).toEqual(['rev-completed']);
    expect(filterRevisionsByTab(all, 'all', 'UTC', now)).toHaveLength(4);
    expect(getRevisionTotalSteps(completed)).toBe(3);
    expect(getRevisionTotalSteps(today)).toBe(5);
  });

  it('validates custom revision intervals and preserves [1, 3, 7, 15, 30]', () => {
    expect(parseRevisionIntervalsInput('30, 1, 7, 15, 3')).toEqual({
      ok: true,
      intervals: [1, 3, 7, 15, 30],
    });
    expect(parseRevisionIntervalsInput('1, 3, 3').ok).toBe(false);
    expect(parseRevisionIntervalsInput('0, 5').ok).toBe(false);
    expect(parseRevisionIntervalsInput('abc').ok).toBe(false);
  });

  it('calls backend endpoints for revision completion, snooze/reschedule, and preference updates', async () => {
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
      'access-1',
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.endsWith('/api/v1/revisions/rev-1/complete') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              completedRevision: makeRevision({ status: 'completed' }),
              nextRevision: makeRevision({ id: 'rev-2', revisionNumber: 2, intervalDays: 3 }),
              scheduleFinished: false,
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/v1/revisions/rev-1/reschedule') && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            success: true,
            data: makeRevision({ scheduledDate: '2026-06-19T09:00:00.000Z' }),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/api/v1/users/preferences') && init?.method === 'PATCH') {
        const prefs: UserPreferences = {
          timezone: 'UTC',
          theme: 'system',
          revisionIntervals: [1, 3, 7, 15, 30],
          dailySummaryEnabled: true,
          dailySummaryTime: '09:00',
          notificationsEnabled: true,
        };
        return new Response(JSON.stringify({ success: true, data: prefs }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ success: true, data: { items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    });

    const { client } = createMobileApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: fetchMock as typeof fetch,
    });

    const completeRes = await client.completeRevision('rev-1');
    expect(completeRes.data.nextRevision?.revisionNumber).toBe(2);

    const rescheduleRes = await client.rescheduleRevision('rev-1', { snoozeDays: 3 });
    expect(rescheduleRes.data.scheduledDate).toBe('2026-06-19T09:00:00.000Z');

    const prefRes = await client.updatePreferences({
      revisionIntervals: [1, 3, 7, 15, 30],
    });
    expect(prefRes.data.revisionIntervals).toEqual([1, 3, 7, 15, 30]);
  });
});

describe('Mobile Local Notifications (Milestone 5.4)', () => {
  it('handles notification permission requests and denial gracefully', async () => {
    const { adapter: deniedAdapter } = createMockAdapter({
      getPermissionsAsync: vi.fn(async () => ({ status: 'undetermined' })),
      requestPermissionsAsync: vi.fn(async () => ({ status: 'denied' })),
    });

    const status = await requestRevisionNotificationPermission(deniedAdapter);
    expect(status).toBe('denied');
    expect(deniedAdapter.setNotificationChannelAsync).toHaveBeenCalledTimes(1);

    const syncRes = await syncRevisionNotifications({
      revisions: [makeRevision()],
      notificationsEnabled: true,
      timeZone: 'UTC',
      now: new Date('2026-06-15T12:00:00.000Z'),
      adapter: deniedAdapter,
    });
    expect(syncRes.skippedReason).toBe('permission_not_granted');
    expect(syncRes.scheduledCount).toBe(0);
  });

  it('schedules pending revisions without duplicates, cancels on completion, and updates on reschedule', async () => {
    const { adapter, scheduled } = createMockAdapter();
    const now = new Date('2026-06-15T12:00:00.000Z');
    const rev1 = makeRevision({ id: 'rev-1', scheduledDate: '2026-06-16T09:00:00.000Z' });
    const revCompleted = makeRevision({ id: 'rev-done', status: 'completed' });

    const first = await syncRevisionNotifications({
      revisions: [rev1, rev1, revCompleted],
      notificationsEnabled: true,
      timeZone: 'UTC',
      now,
      adapter,
    });
    expect(first.scheduledCount).toBe(1);
    expect(scheduled.has('pls-revision-rev-1')).toBe(true);
    expect(scheduled.has('pls-revision-rev-done')).toBe(false);

    // Reschedule rev-1 to 2026-06-20
    const rescheduledRev1 = makeRevision({
      id: 'rev-1',
      scheduledDate: '2026-06-20T09:00:00.000Z',
    });
    const second = await syncRevisionNotifications({
      revisions: [rescheduledRev1],
      notificationsEnabled: true,
      timeZone: 'UTC',
      now,
      adapter,
    });
    expect(second.cancelledCount).toBe(1);
    expect(second.scheduledCount).toBe(1);
    expect(scheduled.get('pls-revision-rev-1')?.triggerDate.toISOString()).toBe(
      '2026-06-20T09:00:00.000Z',
    );

    // Cancel after completion
    await cancelRevisionNotification('rev-1', adapter);
    expect(scheduled.has('pls-revision-rev-1')).toBe(false);
  });

  it('cancels managed notifications when notificationsEnabled is false and extracts tap targets', async () => {
    const { adapter, scheduled } = createMockAdapter();
    scheduled.set('pls-revision-rev-1', { triggerDate: new Date('2026-06-18T09:00:00.000Z') });
    scheduled.set('unrelated-notif', { triggerDate: new Date('2026-06-18T09:00:00.000Z') });

    const res = await syncRevisionNotifications({
      revisions: [makeRevision()],
      notificationsEnabled: false,
      timeZone: 'UTC',
      adapter,
    });

    expect(res.skippedReason).toBe('disabled');
    expect(res.cancelledCount).toBe(1);
    expect(scheduled.has('pls-revision-rev-1')).toBe(false);
    expect(scheduled.has('unrelated-notif')).toBe(true);

    expect(
      extractNotificationTarget({ revisionId: 'rev-1', taskId: 'task-1', roadmapNodeId: null }),
    ).toEqual({
      revisionId: 'rev-1',
      taskId: 'task-1',
      roadmapNodeId: null,
    });
    expect(extractNotificationTarget(null)).toBeNull();
  });
});
