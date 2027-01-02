import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { Note, Revision, RoadmapNodeTree, Task } from '@pls/shared-types';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import {
  buildDashboardRevisionSummary,
  computeTaskCompletionRate,
} from './features/dashboard/utils/dashboard-helpers';
import {
  runOfflineMigrations,
  type SqlBindValue,
  type SqliteExecutor,
} from './features/offline/db/offline-db';
import { getCachedEntities, upsertCachedEntities } from './features/offline/db/offline-repository';
import { filterNotesOffline, filterTasksOffline } from './features/offline/hooks/offline-query-helpers';
import { filterRevisionsOffline, revisionKeys } from './features/revisions/hooks/useRevisions';
import { createMobileApiClient } from './lib/api';
import { calculateRoadmapProgress } from './utils/roadmap-helpers';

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

function makeRevision(overrides: Partial<Revision> = {}): Revision {
  return {
    id: 'rev-1',
    userId: 'user-1',
    sourceType: 'task',
    taskId: 'task-1',
    roadmapNodeId: null,
    sourceTitle: 'Dynamic Programming',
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

describe('M5.8 Mobile Dashboard and Analytics Parity', () => {
  it('computes task completion rate and handles zero tasks safely', () => {
    expect(computeTaskCompletionRate(0, 0)).toBe(0);
    expect(computeTaskCompletionRate(3, 2)).toBe(40);
    expect(computeTaskCompletionRate(0, 5)).toBe(100);
    expect(computeTaskCompletionRate(-2, 4)).toBe(100);
  });

  it('computes revision summary counts and orders overdue items before today', () => {
    const now = new Date('2026-06-16T12:00:00.000Z');
    const summary = buildDashboardRevisionSummary(
      [
        makeRevision({ id: 'r-today', scheduledDate: '2026-06-16T15:00:00.000Z' }),
        makeRevision({ id: 'r-overdue', scheduledDate: '2026-06-15T09:00:00.000Z' }),
        makeRevision({ id: 'r-upcoming', scheduledDate: '2026-06-20T09:00:00.000Z' }),
        makeRevision({
          id: 'r-done',
          status: 'completed',
          scheduledDate: '2026-06-16T08:00:00.000Z',
          completedAt: '2026-06-16T08:30:00.000Z',
        }),
      ],
      'UTC',
      now,
    );

    expect(summary.dueTodayCount).toBe(1);
    expect(summary.overdueCount).toBe(1);
    expect(summary.upcomingCount).toBe(1);
    expect(summary.completedCount).toBe(1);
    expect(summary.actionableRevisions.map((r) => [r.id, r.isOverdue])).toEqual([
      ['r-overdue', true],
      ['r-today', false],
    ]);
  });

  it('supports quick revision completion and query invalidation', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            completedRevision: makeRevision({ status: 'completed' }),
            nextRevision: makeRevision({ id: 'rev-2', revisionNumber: 2, intervalDays: 3 }),
            scheduleFinished: false,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const { client } = createMobileApiClient({
      baseUrl: 'https://api.example.com',
      fetchImpl: fetchMock as typeof fetch,
    });

    const res = await client.completeRevision('rev-1');
    expect(res.data.completedRevision.status).toBe('completed');
    expect(res.data.nextRevision?.revisionNumber).toBe(2);

    const qc = new QueryClient();
    const invalidateSpy = vi.spyOn(qc, 'invalidateQueries');
    await qc.invalidateQueries({ queryKey: revisionKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['revisions'] });
  });

  it('calculates roadmap progress from topic trees and orders recent notes', () => {
    const tree: RoadmapNodeTree[] = [
      {
        id: 'sec-1',
        roadmapId: 'rm-1',
        userId: 'u-1',
        parentId: null,
        title: 'Foundations',
        type: 'section',
        status: 'in_progress',
        position: 0,
        estimatedDurationMinutes: null,
        createdAt: '',
        updatedAt: '',
        children: [
          {
            id: 'top-1',
            roadmapId: 'rm-1',
            userId: 'u-1',
            parentId: 'sec-1',
            title: 'HTTP',
            type: 'topic',
            status: 'completed',
            position: 0,
            estimatedDurationMinutes: null,
            createdAt: '',
            updatedAt: '',
            children: [],
          },
          {
            id: 'top-2',
            roadmapId: 'rm-1',
            userId: 'u-1',
            parentId: 'sec-1',
            title: 'TCP',
            type: 'topic',
            status: 'not_started',
            position: 1,
            estimatedDurationMinutes: null,
            createdAt: '',
            updatedAt: '',
            children: [],
          },
        ],
      },
    ];
    expect(calculateRoadmapProgress(tree)).toEqual({
      completed: 1,
      total: 3,
      percentage: 33,
    });

    const notes: Note[] = [
      {
        id: 'n1',
        userId: 'u-1',
        title: 'Older',
        content: 'a',
        taskId: 't1',
        roadmapNodeId: null,
        folderIds: [],
        tagIds: [],
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-01T00:00:00.000Z',
      },
      {
        id: 'n2',
        userId: 'u-1',
        title: 'Newer',
        content: 'b',
        taskId: 't1',
        roadmapNodeId: null,
        folderIds: [],
        tagIds: [],
        createdAt: '2026-06-01T00:00:00.000Z',
        updatedAt: '2026-06-05T00:00:00.000Z',
      },
    ];
    const recent = filterNotesOffline(notes, { page: 1, limit: 5 });
    expect(recent.items.map((n) => n.id)).toEqual(['n2', 'n1']);
  });

  it('serves cached tasks, revisions, and notes offline and preserves Home refresh-loop safety', async () => {
    const db = createSqliteExecutor();
    await runOfflineMigrations(db);

    const task: Task = {
      id: 't-1',
      userId: 'u-1',
      title: 'Cached Task',
      status: 'completed',
      priority: 'medium',
      startDate: null,
      dueDate: null,
      estimatedDurationMinutes: null,
      actualDurationMinutes: null,
      recurrence: null,
      completedAt: '2026-06-15T10:00:00.000Z',
      folderIds: [],
      tagIds: [],
      roadmapNodeIds: [],
      position: 0,
      createdAt: '2026-06-14T10:00:00.000Z',
      updatedAt: '2026-06-15T10:00:00.000Z',
    };
    const rev = makeRevision({ id: 'r-cached', userId: 'u-1' });

    await upsertCachedEntities(db, 'u-1', 'task', [task]);
    await upsertCachedEntities(db, 'u-1', 'revision', [rev]);

    const cachedTasks = await getCachedEntities<Task>(db, 'u-1', 'task');
    const cachedRevs = await getCachedEntities<Revision>(db, 'u-1', 'revision');
    expect(filterTasksOffline(cachedTasks.items, { status: 'completed' }).meta.total).toBe(1);
    expect(filterRevisionsOffline(cachedRevs.items, { status: 'pending' }).meta.total).toBe(1);

    const dashboardSource = readFileSync(
      resolve(__dirname, '../app/(tabs)/index.tsx'),
      'utf8',
    );
    expect(dashboardSource).toMatch(/const refetchAll = useCallback\([\s\S]*?\[queryClient\]\)/);
  });
});
