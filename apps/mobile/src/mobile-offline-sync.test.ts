import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import { ApiClientError, type ApiClient } from '@pls/api-client';
import type { Folder, Note, Task } from '@pls/shared-types';
import { beforeEach, describe, expect, it, vi } from 'vitest';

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

import {
  runOfflineMigrations,
  type SqlBindValue,
  type SqliteExecutor,
} from './features/offline/db/offline-db';
import {
  enqueueSyncOperation,
  getCachedEntities,
  getCachedEntityById,
  getQueueCounts,
  getSyncMeta,
  listQueueItems,
  upsertCachedEntities,
  upsertLocalEntity,
} from './features/offline/db/offline-repository';
import { OFFLINE_SCHEMA_VERSION } from './features/offline/db/schema';
import {
  buildFolderTreeFromFlat,
  filterNotesOffline,
  filterTasksOffline,
} from './features/offline/hooks/offline-query-helpers';
import {
  MAX_SYNC_RETRIES,
  processSyncQueue,
  resolveConflictKeepServer,
} from './features/offline/sync/sync-engine';
import { NetworkRequestError } from './lib/api';

function createInMemorySqliteExecutor(db = new DatabaseSync(':memory:')): {
  db: DatabaseSync;
  executor: SqliteExecutor;
} {
  const executor: SqliteExecutor = {
    execAsync: async (sql) => {
      db.exec(sql);
    },
    runAsync: async (sql, params: SqlBindValue[] = []) => {
      const stmt = db.prepare(sql);
      stmt.run(...(params as SQLInputValue[]));
    },
    getFirstAsync: async <T,>(sql: string, params: SqlBindValue[] = []) => {
      const stmt = db.prepare(sql);
      const row = stmt.get(...(params as SQLInputValue[]));
      return (row as T | undefined) ?? null;
    },
    getAllAsync: async <T,>(sql: string, params: SqlBindValue[] = []) => {
      const stmt = db.prepare(sql);
      return stmt.all(...(params as SQLInputValue[])) as T[];
    },
  };
  return { db, executor };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'srv-task-1',
    userId: 'user-1',
    title: 'Server Task',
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
    ...overrides,
  };
}

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: 'srv-note-1',
    userId: 'user-1',
    title: 'Server Note',
    content: 'Initial content',
    taskId: 'srv-task-1',
    roadmapNodeId: null,
    folderIds: [],
    tagIds: [],
    createdAt: '2026-06-01T10:00:00.000Z',
    updatedAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('M5.5 Offline SQLite Schema, Reads, Writes & Sync Engine', () => {
  let rawDb: DatabaseSync;
  let executor: SqliteExecutor;

  beforeEach(async () => {
    const setup = createInMemorySqliteExecutor();
    rawDb = setup.db;
    executor = setup.executor;
    await runOfflineMigrations(executor);
  });

  it('runs SQLite migrations idempotently and caches/queries offline entities', async () => {
    const version = await runOfflineMigrations(executor);
    expect(version).toBe(OFFLINE_SCHEMA_VERSION);

    const serverTask = makeTask({ id: 't1', title: 'Algorithm Study', priority: 'high' });
    const pendingTask = makeTask({ id: 'local-task-1', title: 'Offline Draft', priority: 'urgent' });
    await upsertCachedEntities(executor, 'user-1', 'task', [serverTask]);
    await upsertLocalEntity(executor, 'user-1', 'task', pendingTask, 'pending');

    // Server refresh must not clobber un-synced local edits
    await upsertCachedEntities(executor, 'user-1', 'task', [
      makeTask({ id: 'local-task-1', title: 'Stale' }),
    ]);

    const cached = await getCachedEntities<Task>(executor, 'user-1', 'task');
    expect(cached.items).toHaveLength(2);
    expect(cached.syncStatusById['local-task-1']).toBe('pending');

    const filtered = filterTasksOffline(cached.items, { priority: 'urgent' });
    expect(filtered.items.map((t) => t.id)).toEqual(['local-task-1']);

    const noteFiltered = filterNotesOffline(
      [makeNote({ id: 'n1', title: 'Graph Notes', content: 'BFS and DFS' })],
      { search: 'bfs' },
    );
    expect(noteFiltered.items).toHaveLength(1);

    const tree = buildFolderTreeFromFlat([
      { id: 'f1', userId: 'user-1', name: 'Root', parentId: null, position: 0, createdAt: '', updatedAt: '' } as Folder,
      { id: 'f2', userId: 'user-1', name: 'Child', parentId: 'f1', position: 0, createdAt: '', updatedAt: '' } as Folder,
    ]);
    expect(tree[0]?.children[0]?.id).toBe('f2');
  });

  it('prevents duplicate queue operations and persists queue across simulated restarts', async () => {
    const task = makeTask({ id: 't1', title: 'Before' });
    await upsertLocalEntity(executor, 'user-1', 'task', task, 'pending');

    // Coalesce multiple consecutive updates for the same entity
    const op1 = await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'update',
      entityId: 't1',
      payload: { title: 'Edit 1' },
      baseUpdatedAt: task.updatedAt,
    });
    const op2 = await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'update',
      entityId: 't1',
      payload: { status: 'completed' },
      baseUpdatedAt: task.updatedAt,
    });
    expect(op1).toBe(op2);

    // Simulate app restart by creating a new executor over the same SQLite DB instance
    const { executor: restartedExecutor } = createInMemorySqliteExecutor(rawDb);
    const queued = await listQueueItems(restartedExecutor, 'user-1');
    expect(queued).toHaveLength(1);
    expect(JSON.parse(queued[0]!.payload_json)).toEqual({
      title: 'Edit 1',
      status: 'completed',
    });

    // Deleting a never-synced local creation removes its pending create op instead of syncing both
    await enqueueSyncOperation(restartedExecutor, {
      userId: 'user-1',
      entityType: 'note',
      operation: 'create',
      entityId: 'local-note-99',
      payload: { title: 'Temp', content: '', taskId: 't1' },
    });
    await enqueueSyncOperation(restartedExecutor, {
      userId: 'user-1',
      entityType: 'note',
      operation: 'delete',
      entityId: 'local-note-99',
      payload: {},
    });
    const counts = await getQueueCounts(restartedExecutor, 'user-1');
    expect(counts.pending).toBe(1);
  });

  it('syncs dependent operations in order and remaps local IDs to server IDs', async () => {
    const localFolderId = 'local-folder-1';
    const localTaskId = 'local-task-1';
    const localNoteId = 'local-note-1';

    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'folder',
      operation: 'create',
      entityId: localFolderId,
      payload: { name: 'DSA' },
    });
    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'create',
      entityId: localTaskId,
      payload: { title: 'Solve Trees', folderIds: [localFolderId] },
    });
    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'note',
      operation: 'create',
      entityId: localNoteId,
      payload: { title: 'Tree Note', content: 'Inorder', taskId: localTaskId },
    });

    const callOrder: string[] = [];
    const mockClient = {
      createFolder: vi.fn(async (body: { name: string }) => {
        callOrder.push(`folder:${body.name}`);
        return {
          success: true,
          data: {
            id: 'srv-folder-1',
            userId: 'user-1',
            name: body.name,
            parentId: null,
            position: 0,
            createdAt: '2026-06-02T10:00:00.000Z',
            updatedAt: '2026-06-02T10:00:00.000Z',
          },
        };
      }),
      createTask: vi.fn(async (body: { title: string; folderIds?: string[] }) => {
        callOrder.push(`task:${body.folderIds?.join(',')}`);
        return {
          success: true,
          data: makeTask({ id: 'srv-task-1', title: body.title, folderIds: body.folderIds ?? [] }),
        };
      }),
      createNote: vi.fn(async (body: { title: string; taskId?: string | null }) => {
        callOrder.push(`note:${body.taskId}`);
        return {
          success: true,
          data: makeNote({ id: 'srv-note-1', title: body.title, taskId: body.taskId ?? null }),
        };
      }),
    } as unknown as ApiClient;

    const result = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: mockClient,
      isOnline: true,
      now: new Date('2026-06-02T10:00:00.000Z'),
    });

    expect(result.succeeded).toBe(3);
    expect(callOrder).toEqual(['folder:DSA', 'task:srv-folder-1', 'note:srv-task-1']);
    expect(await listQueueItems(executor, 'user-1')).toHaveLength(0);
    expect(await getSyncMeta(executor, 'last_successful_sync_at:user-1')).toBe(
      '2026-06-02T10:00:00.000Z',
    );
    const resolvedTask = await getCachedEntityById<Task>(executor, 'user-1', 'task', localTaskId);
    expect(resolvedTask?.item.id).toBe('srv-task-1');
  });

  it('retries transient 5xx failures with backoff, handles 401 auth expiry, and stops offline', async () => {
    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'create',
      entityId: 'local-task-retry',
      payload: { title: 'Flaky Task' },
    });

    const serverErrorClient = {
      createTask: vi.fn(async () => {
        throw new ApiClientError(503, { code: 'UNAVAILABLE', message: 'Backend restarting' });
      }),
    } as unknown as ApiClient;

    const r1 = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: serverErrorClient,
      isOnline: true,
      now: new Date('2026-06-02T10:00:00.000Z'),
    });
    expect(r1.failed).toBe(0);
    const q1 = await listQueueItems(executor, 'user-1');
    expect(q1[0]!.retry_count).toBe(1);
    expect(q1[0]!.next_retry_at).not.toBeNull();

    // Exhaust retries (advancing clock past each backoff window)
    for (let i = 1; i < MAX_SYNC_RETRIES; i++) {
      await processSyncQueue({
        db: executor,
        userId: 'user-1',
        client: serverErrorClient,
        isOnline: true,
        now: new Date(Date.UTC(2026, 5, 2, 10 + i, 0, 0)),
      });
    }
    const qExhausted = await listQueueItems(executor, 'user-1');
    expect(qExhausted[0]!.status).toBe('failed');

    // Auth expiry (401) preserves queue without dropping pending work
    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'create',
      entityId: 'local-task-auth',
      payload: { title: 'Auth Task' },
    });
    const authClient = {
      createTask: vi.fn(async () => {
        throw new ApiClientError(401, { code: 'UNAUTHORIZED', message: 'Token expired' });
      }),
    } as unknown as ApiClient;
    const rAuth = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: authClient,
      isOnline: true,
    });
    expect(rAuth.stoppedOnAuthError).toBe(true);

    // Network loss stops cleanly
    const netClient = {
      createTask: vi.fn(async () => {
        throw new NetworkRequestError();
      }),
    } as unknown as ApiClient;
    const rNet = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: netClient,
      isOnline: true,
    });
    expect(rNet.stoppedOffline).toBe(true);
  });

  it('detects update conflicts without overwriting newer server data and supports resolution', async () => {
    const baseTask = makeTask({
      id: 'srv-task-1',
      title: 'Original',
      updatedAt: '2026-06-01T10:00:00.000Z',
    });
    await upsertLocalEntity(executor, 'user-1', 'task', baseTask, 'pending');
    const queueId = await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'update',
      entityId: 'srv-task-1',
      payload: { title: 'Offline Edit' },
      baseUpdatedAt: baseTask.updatedAt,
    });

    const newerServerTask = makeTask({
      id: 'srv-task-1',
      title: 'Edited on Web',
      updatedAt: '2026-06-01T11:00:00.000Z',
    });

    const conflictClient = {
      getTask: vi.fn(async () => ({ success: true, data: newerServerTask })),
      updateTask: vi.fn(async () => ({
        success: true,
        data: makeTask({ id: 'srv-task-1', title: 'Offline Edit', updatedAt: '2026-06-01T12:00:00.000Z' }),
      })),
    } as unknown as ApiClient;

    const rConflict = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: conflictClient,
      isOnline: true,
    });
    expect(rConflict.conflicts).toBe(1);
    expect(conflictClient.updateTask).not.toHaveBeenCalled();

    const queued = await listQueueItems(executor, 'user-1');
    expect(queued[0]!.status).toBe('conflict');

    // Resolve by keeping server snapshot
    await resolveConflictKeepServer(executor, 'user-1', queued[0]!);
    expect(await listQueueItems(executor, 'user-1')).toHaveLength(0);
    const resolved = await getCachedEntityById<Task>(executor, 'user-1', 'task', 'srv-task-1');
    expect(resolved?.item.title).toBe('Edited on Web');
    expect(resolved?.syncStatus).toBe('synced');

    // Force overwrite works when user chooses Keep Mine
    const forceId = await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'task',
      operation: 'update',
      entityId: 'srv-task-1',
      payload: { title: 'Offline Edit' },
      baseUpdatedAt: '2026-06-01T10:00:00.000Z',
    });
    expect(queueId).toBeTruthy();
    const rForce = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: conflictClient,
      isOnline: true,
      forceOverwriteIds: new Set([forceId!]),
    });
    expect(rForce.succeeded).toBe(1);
    expect(conflictClient.updateTask).toHaveBeenCalledTimes(1);
  });

  it('does not trigger a false conflict when updating an offline-created note in the same sync cycle', async () => {
    const localNoteId = 'local-note-offline-edit';
    const localCreatedAt = '2026-06-01T09:00:00.000Z';
    const serverCreatedAt = '2026-06-01T12:00:00.000Z';

    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'note',
      operation: 'create',
      entityId: localNoteId,
      payload: { title: 'Draft', content: 'v1', taskId: 'srv-task-1' },
    });
    await enqueueSyncOperation(executor, {
      userId: 'user-1',
      entityType: 'note',
      operation: 'update',
      entityId: localNoteId,
      payload: { content: 'v2 after autosave' },
      baseUpdatedAt: localCreatedAt,
    });

    const noteClient = {
      createNote: vi.fn(async () => ({
        success: true,
        data: makeNote({
          id: 'srv-note-new',
          title: 'Draft',
          content: 'v1',
          updatedAt: serverCreatedAt,
        }),
      })),
      getNote: vi.fn(async () => ({
        success: true,
        data: makeNote({
          id: 'srv-note-new',
          title: 'Draft',
          content: 'v1',
          updatedAt: serverCreatedAt,
        }),
      })),
      updateNote: vi.fn(async (_id: string, body: { content?: string }) => ({
        success: true,
        data: makeNote({
          id: 'srv-note-new',
          title: 'Draft',
          content: body.content ?? 'v2 after autosave',
          updatedAt: '2026-06-01T12:00:01.000Z',
        }),
      })),
    } as unknown as ApiClient;

    const result = await processSyncQueue({
      db: executor,
      userId: 'user-1',
      client: noteClient,
      isOnline: true,
    });

    expect(result.conflicts).toBe(0);
    expect(result.succeeded).toBe(2);
    expect(result.syncedEntityTypes).toEqual(['note']);
    expect(noteClient.updateNote).toHaveBeenCalledTimes(1);
    expect(await listQueueItems(executor, 'user-1')).toHaveLength(0);
  });

  it('keeps Dashboard useFocusEffect refetch callback free of unstable query result dependencies', () => {
    const dashboardSource = readFileSync(
      resolve(__dirname, '../app/(tabs)/index.tsx'),
      'utf8',
    );
    expect(dashboardSource).toContain('queryClient.refetchQueries');
    expect(dashboardSource).toMatch(
      /const refetchAll = useCallback\([\s\S]*?\[queryClient\]\)/,
    );
  });
});
