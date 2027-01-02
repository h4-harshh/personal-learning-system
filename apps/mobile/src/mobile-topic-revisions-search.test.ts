import type { Note, Revision, Roadmap, Task } from '@pls/shared-types';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

vi.mock('expo-network', () => ({
  getNetworkStateAsync: vi.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  addNetworkStateListener: vi.fn(() => ({ remove: vi.fn() })),
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import { filterRevisionsOffline } from './features/revisions/hooks/useRevisions';
import {
  buildTopicRevisionSchedulePayload,
  getRevisionTimingState,
  hasActiveTopicRevision,
} from './features/revisions/utils/revision-helpers';
import {
  filterGlobalSearchOffline,
  filterMatchingRoadmaps,
  GLOBAL_SEARCH_DEBOUNCE_MS,
  hasGlobalSearchResults,
  normalizeSearchQuery,
  shouldExecuteGlobalSearch,
} from './features/search/utils/global-search-helpers';

const VALID_NODE_ID = '65f1a2b3c4d5e6f7a8b9c0d1';
const OTHER_NODE_ID = '65f1a2b3c4d5e6f7a8b9c0d2';

function makeRevision(overrides: Partial<Revision> = {}): Revision {
  return {
    id: 'rev-1',
    userId: 'user-1',
    sourceType: 'roadmap_node',
    taskId: null,
    roadmapNodeId: VALID_NODE_ID,
    sourceTitle: 'Binary Search',
    revisionNumber: 1,
    intervalDays: 1,
    scheduledDate: '2026-03-10T09:00:00.000Z',
    status: 'pending',
    completedAt: null,
    scheduleFinished: false,
    intervalsSnapshot: [1, 3, 7, 28, 90],
    taskPriority: 'high',
    createdAt: '2026-03-09T09:00:00.000Z',
    updatedAt: '2026-03-09T09:00:00.000Z',
    ...overrides,
  };
}

describe('M5.11 topic revision scheduling & visibility', () => {
  it('validates topic revision schedule payloads with roadmapNodeId and optional startDate', () => {
    const valid = buildTopicRevisionSchedulePayload(VALID_NODE_ID);
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.roadmapNodeId).toBe(VALID_NODE_ID);
      expect(valid.data.taskId).toBeUndefined();
    }

    const withDate = buildTopicRevisionSchedulePayload(VALID_NODE_ID, '2026-03-10T00:00:00.000Z');
    expect(withDate.ok).toBe(true);

    const emptyNode = buildTopicRevisionSchedulePayload('');
    expect(emptyNode.ok).toBe(false);

    const badDate = buildTopicRevisionSchedulePayload(VALID_NODE_ID, 'not-a-date');
    expect(badDate.ok).toBe(false);
  });

  it('detects active pending revisions to prevent duplicate schedule creation', () => {
    const pending = makeRevision({ roadmapNodeId: VALID_NODE_ID, status: 'pending' });
    const completed = makeRevision({ id: 'rev-2', roadmapNodeId: OTHER_NODE_ID, status: 'completed' });

    expect(hasActiveTopicRevision([pending, completed], VALID_NODE_ID)).toBe(true);
    expect(hasActiveTopicRevision([pending, completed], OTHER_NODE_ID)).toBe(false);
  });

  it('classifies due, overdue, upcoming, completed, and cancelled topic revisions accurately', () => {
    const now = new Date('2026-03-10T12:00:00.000Z');

    expect(
      getRevisionTimingState(
        makeRevision({ scheduledDate: '2026-03-09T23:59:59.000Z', status: 'pending' }),
        'UTC',
        now,
      ),
    ).toBe('overdue');

    expect(
      getRevisionTimingState(
        makeRevision({ scheduledDate: '2026-03-10T15:00:00.000Z', status: 'pending' }),
        'UTC',
        now,
      ),
    ).toBe('due');

    expect(
      getRevisionTimingState(
        makeRevision({ scheduledDate: '2026-03-11T08:00:00.000Z', status: 'pending' }),
        'UTC',
        now,
      ),
    ).toBe('upcoming');

    expect(
      getRevisionTimingState(makeRevision({ status: 'completed' }), 'UTC', now),
    ).toBe('completed');
    expect(
      getRevisionTimingState(makeRevision({ status: 'cancelled' }), 'UTC', now),
    ).toBe('cancelled');
  });

  it('filters revisions by roadmapNodeId offline', () => {
    const r1 = makeRevision({ id: 'r1', roadmapNodeId: VALID_NODE_ID });
    const r2 = makeRevision({ id: 'r2', roadmapNodeId: OTHER_NODE_ID });

    const res = filterRevisionsOffline([r1, r2], {
      page: 1,
      limit: 20,
      roadmapNodeId: VALID_NODE_ID,
      sortBy: 'scheduledDate',
      sortOrder: 'asc',
    });
    expect(res.items.map((r) => r.id)).toEqual(['r1']);
  });
});

describe('M5.11 global quick search', () => {
  it('enforces 300ms debounce constant and skips empty or whitespace-only queries', () => {
    expect(GLOBAL_SEARCH_DEBOUNCE_MS).toBe(300);
    expect(shouldExecuteGlobalSearch(normalizeSearchQuery(''))).toBe(false);
    expect(shouldExecuteGlobalSearch(normalizeSearchQuery('   \n\t '))).toBe(false);
    expect(shouldExecuteGlobalSearch(normalizeSearchQuery('  react '))).toBe(true);
  });

  it('filters roadmaps client-side by title and description with result limits', () => {
    const roadmaps: Roadmap[] = [
      {
        id: 'rm-1',
        userId: 'user-1',
        title: 'Backend Engineering',
        description: 'APIs and Databases',
        status: 'active',
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
      {
        id: 'rm-2',
        userId: 'user-1',
        title: 'Frontend Systems',
        description: 'React and TypeScript',
        status: 'active',
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ];

    expect(filterMatchingRoadmaps(roadmaps, 'react').map((r) => r.id)).toEqual(['rm-2']);
    expect(filterMatchingRoadmaps(roadmaps, 'backend').map((r) => r.id)).toEqual(['rm-1']);
    expect(filterMatchingRoadmaps(roadmaps, '   ')).toEqual([]);
  });

  it('searches cached tasks, roadmaps, and notes offline and groups results', () => {
    const tasks: Task[] = [
      {
        id: 't-1',
        userId: 'user-1',
        title: 'Learn GraphQL',
        description: 'Queries and mutations',
        status: 'todo',
        priority: 'high',
        startDate: null,
        dueDate: null,
        estimatedDurationMinutes: null,
        actualDurationMinutes: null,
        position: 0,
        completedAt: null,
        recurrence: null,
        folderIds: [],
        tagIds: [],
        roadmapNodeIds: [],
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ];
    const roadmaps: Roadmap[] = [
      {
        id: 'rm-1',
        userId: 'user-1',
        title: 'GraphQL Mastery',
        status: 'active',
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ];
    const notes: Note[] = [
      {
        id: 'n-1',
        userId: 'user-1',
        taskId: 't-1',
        roadmapNodeId: null,
        folderIds: [],
        tagIds: [],
        title: 'Schema Design',
        content: 'GraphQL types and resolvers',
        createdAt: '2026-03-01T00:00:00.000Z',
        updatedAt: '2026-03-01T00:00:00.000Z',
      },
    ];

    const res = filterGlobalSearchOffline({ tasks, roadmaps, notes }, 'graphql');
    expect(res.fromCache).toBe(true);
    expect(res.tasks.map((t) => t.id)).toEqual(['t-1']);
    expect(res.roadmaps.map((r) => r.id)).toEqual(['rm-1']);
    expect(res.notes.map((n) => n.id)).toEqual(['n-1']);
    expect(hasGlobalSearchResults(res)).toBe(true);

    const empty = filterGlobalSearchOffline({ tasks, roadmaps, notes }, 'nonexistent');
    expect(hasGlobalSearchResults(empty)).toBe(false);
  });
});
