import { ApiClientError, type ApiClient } from '@pls/api-client';
import type {
  CreateFolderRequest,
  CreateNoteRequest,
  CreateTagRequest,
  CreateTaskRequest,
  UpdateFolderRequest,
  UpdateNoteRequest,
  UpdateTagRequest,
  UpdateTaskRequest,
} from '@pls/shared-types';
import { NetworkRequestError } from '../../../lib/api';
import type { SqliteExecutor } from '../db/offline-db';
import type { OfflineEntityType } from '../db/schema';
import {
  isLocalEntityId,
  listQueueItems,
  resolveServerId,
  saveIdMapping,
  setSyncMeta,
  upsertLocalEntity,
  type SyncQueueRow,
} from '../db/offline-repository';

export const MAX_SYNC_RETRIES = 5;

export function logSyncTiming(event: string, metrics: Record<string, string | number | boolean>): void {
  const isDev =
    typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';
  if (isDev && process.env.NODE_ENV !== 'test') {
    console.info(`[PLS Sync] ${event}`, metrics);
  }
}

export interface SyncCycleResult {
  processed: number;
  succeeded: number;
  conflicts: number;
  failed: number;
  syncedEntityTypes: OfflineEntityType[];
  stoppedOnAuthError: boolean;
  stoppedOffline: boolean;
}

export function computeBackoffMs(retryCount: number): number {
  return Math.min(300_000, 2_000 * 2 ** Math.max(0, retryCount));
}

function isTransientError(err: unknown): boolean {
  if (err instanceof NetworkRequestError) return true;
  if (err instanceof ApiClientError) {
    return err.statusCode >= 500 || err.statusCode === 429 || err.statusCode === 408;
  }
  return false;
}

async function resolvePayloadIds(
  db: SqliteExecutor,
  userId: string,
  payload: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const next: Record<string, unknown> = { ...payload };

  if (Array.isArray(next.folderIds)) {
    const resolved: string[] = [];
    for (const id of next.folderIds as string[]) {
      const serverId = await resolveServerId(db, userId, 'folder', id);
      if (serverId && !isLocalEntityId(serverId)) resolved.push(serverId);
    }
    next.folderIds = resolved;
  }

  if (Array.isArray(next.tagIds)) {
    const resolved: string[] = [];
    for (const id of next.tagIds as string[]) {
      const serverId = await resolveServerId(db, userId, 'tag', id);
      if (serverId && !isLocalEntityId(serverId)) resolved.push(serverId);
    }
    next.tagIds = resolved;
  }

  if (typeof next.taskId === 'string' && isLocalEntityId(next.taskId)) {
    const serverId = await resolveServerId(db, userId, 'task', next.taskId);
    if (!serverId) {
      throw new Error('Dependent task has not synced yet.');
    }
    next.taskId = serverId;
  }

  if (typeof next.parentId === 'string' && isLocalEntityId(next.parentId)) {
    const serverId = await resolveServerId(db, userId, 'folder', next.parentId);
    if (!serverId) {
      throw new Error('Dependent parent folder has not synced yet.');
    }
    next.parentId = serverId;
  }

  return next;
}

async function checkUpdateConflict(
  row: SyncQueueRow,
  targetId: string,
  client: ApiClient,
): Promise<{ conflict: false } | { conflict: true; serverSnapshot: unknown }> {
  if (!row.base_updated_at) {
    return { conflict: false };
  }

  const baseMs = new Date(row.base_updated_at).getTime();
  if (Number.isNaN(baseMs)) return { conflict: false };

  const startMs = Date.now();
  let serverEntity: { updatedAt?: string } | null = null;

  if (row.entity_type === 'task') {
    serverEntity = (await client.getTask(targetId)).data;
  } else if (row.entity_type === 'note') {
    serverEntity = (await client.getNote(targetId)).data;
  } else if (row.entity_type === 'folder') {
    serverEntity = (await client.getFolder(targetId)).data;
  } else if (row.entity_type === 'tag') {
    const tags = (await client.listTags()).data;
    serverEntity = tags.find((t) => t.id === targetId) ?? null;
  }

  const hasConflict = Boolean(
    serverEntity?.updatedAt &&
      !Number.isNaN(new Date(serverEntity.updatedAt).getTime()) &&
      new Date(serverEntity.updatedAt).getTime() > baseMs,
  );

  logSyncTiming('conflict_check', {
    entityType: row.entity_type,
    durationMs: Date.now() - startMs,
    conflict: hasConflict,
  });

  if (hasConflict) {
    return { conflict: true, serverSnapshot: serverEntity };
  }

  return { conflict: false };
}

async function syncPendingBaseTimestampAfterCreate(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  localEntityId: string,
  createdUpdatedAt: string,
): Promise<void> {
  await db.runAsync(
    `UPDATE sync_queue SET base_updated_at = ?
     WHERE user_id = ? AND entity_type = ? AND entity_id = ? AND operation = 'update' AND status = 'pending';`,
    [createdUpdatedAt, userId, entityType, localEntityId],
  );
}

async function executeQueueItem(
  db: SqliteExecutor,
  userId: string,
  row: SyncQueueRow,
  client: ApiClient,
  forceOverwrite: boolean,
  createdInCycle: Set<string>,
): Promise<'synced' | 'conflict'> {
  const rawPayload = JSON.parse(row.payload_json) as Record<string, unknown>;
  const payload = await resolvePayloadIds(db, userId, rawPayload);

  if (row.operation === 'create') {
    const apiStart = Date.now();
    if (row.entity_type === 'task') {
      const created = (await client.createTask(payload as unknown as CreateTaskRequest)).data;
      logSyncTiming('api_create', { entityType: 'task', durationMs: Date.now() - apiStart });
      await saveIdMapping(db, userId, 'task', row.entity_id, created.id);
      await syncPendingBaseTimestampAfterCreate(db, userId, 'task', row.entity_id, created.updatedAt);
      await db.runAsync('DELETE FROM cached_entities WHERE user_id = ? AND entity_type = ? AND id = ?;', [
        userId,
        'task',
        row.entity_id,
      ]);
      await upsertLocalEntity(db, userId, 'task', created, 'synced', null, created.updatedAt);
      createdInCycle.add(`task:${row.entity_id}`);
      return 'synced';
    }
    if (row.entity_type === 'note') {
      const created = (await client.createNote(payload as unknown as CreateNoteRequest)).data;
      logSyncTiming('api_create', { entityType: 'note', durationMs: Date.now() - apiStart });
      await saveIdMapping(db, userId, 'note', row.entity_id, created.id);
      await syncPendingBaseTimestampAfterCreate(db, userId, 'note', row.entity_id, created.updatedAt);
      await db.runAsync('DELETE FROM cached_entities WHERE user_id = ? AND entity_type = ? AND id = ?;', [
        userId,
        'note',
        row.entity_id,
      ]);
      await upsertLocalEntity(db, userId, 'note', created, 'synced', null, created.updatedAt);
      createdInCycle.add(`note:${row.entity_id}`);
      return 'synced';
    }
    if (row.entity_type === 'folder') {
      const created = (await client.createFolder(payload as unknown as CreateFolderRequest)).data;
      logSyncTiming('api_create', { entityType: 'folder', durationMs: Date.now() - apiStart });
      await saveIdMapping(db, userId, 'folder', row.entity_id, created.id);
      await syncPendingBaseTimestampAfterCreate(db, userId, 'folder', row.entity_id, created.updatedAt);
      await db.runAsync('DELETE FROM cached_entities WHERE user_id = ? AND entity_type = ? AND id = ?;', [
        userId,
        'folder',
        row.entity_id,
      ]);
      await upsertLocalEntity(db, userId, 'folder', created, 'synced', null, created.updatedAt);
      createdInCycle.add(`folder:${row.entity_id}`);
      return 'synced';
    }
    if (row.entity_type === 'tag') {
      const created = (await client.createTag(payload as unknown as CreateTagRequest)).data;
      logSyncTiming('api_create', { entityType: 'tag', durationMs: Date.now() - apiStart });
      await saveIdMapping(db, userId, 'tag', row.entity_id, created.id);
      await syncPendingBaseTimestampAfterCreate(db, userId, 'tag', row.entity_id, created.updatedAt);
      await db.runAsync('DELETE FROM cached_entities WHERE user_id = ? AND entity_type = ? AND id = ?;', [
        userId,
        'tag',
        row.entity_id,
      ]);
      await upsertLocalEntity(db, userId, 'tag', created, 'synced', null, created.updatedAt);
      createdInCycle.add(`tag:${row.entity_id}`);
      return 'synced';
    }
  }

  const targetId = await resolveServerId(db, userId, row.entity_type, row.entity_id);
  if (!targetId) {
    throw new Error(`Missing server ID mapping for ${row.entity_type}:${row.entity_id}`);
  }

  if (row.operation === 'update') {
    if (!forceOverwrite && !createdInCycle.has(`${row.entity_type}:${row.entity_id}`)) {
      const conflictCheck = await checkUpdateConflict(row, targetId, client);
      if (conflictCheck.conflict) {
        await db.runAsync(
          `UPDATE sync_queue
           SET status = 'conflict', last_error = ?, server_snapshot_json = ?, updated_at = ?
           WHERE id = ?;`,
          [
            'Server record was modified after your offline edit.',
            JSON.stringify(conflictCheck.serverSnapshot),
            new Date().toISOString(),
            row.id,
          ],
        );
        await db.runAsync(
          `UPDATE cached_entities SET sync_status = 'conflict' WHERE user_id = ? AND entity_type = ? AND id = ?;`,
          [userId, row.entity_type, row.entity_id],
        );
        return 'conflict';
      }
    }

    if (row.entity_type === 'task') {
      const updated = (
        await client.updateTask(targetId, payload as unknown as UpdateTaskRequest)
      ).data;
      await upsertLocalEntity(db, userId, 'task', updated, 'synced', null, updated.updatedAt);
      return 'synced';
    }
    if (row.entity_type === 'note') {
      const updated = (
        await client.updateNote(targetId, payload as unknown as UpdateNoteRequest)
      ).data;
      await upsertLocalEntity(db, userId, 'note', updated, 'synced', null, updated.updatedAt);
      return 'synced';
    }
    if (row.entity_type === 'folder') {
      const updated = (
        await client.updateFolder(targetId, payload as unknown as UpdateFolderRequest)
      ).data;
      await upsertLocalEntity(db, userId, 'folder', updated, 'synced', null, updated.updatedAt);
      return 'synced';
    }
    if (row.entity_type === 'tag') {
      const updated = (
        await client.updateTag(targetId, payload as unknown as UpdateTagRequest)
      ).data;
      await upsertLocalEntity(db, userId, 'tag', updated, 'synced', null, updated.updatedAt);
      return 'synced';
    }
  }

  if (row.operation === 'delete') {
    if (row.entity_type === 'task') await client.deleteTask(targetId);
    else if (row.entity_type === 'note') await client.deleteNote(targetId);
    else if (row.entity_type === 'folder') await client.deleteFolder(targetId);
    else if (row.entity_type === 'tag') await client.deleteTag(targetId);
    return 'synced';
  }

  throw new Error(`Unsupported sync operation: ${row.entity_type} ${row.operation}`);
}

export async function processSyncQueue(params: {
  db: SqliteExecutor;
  userId: string;
  client: ApiClient;
  isOnline: boolean;
  now?: Date;
  forceOverwriteIds?: Set<string>;
  includeFailed?: boolean;
}): Promise<SyncCycleResult> {
  const { db, userId, client, isOnline, now = new Date(), forceOverwriteIds, includeFailed } = params;

  const cycleStart = Date.now();
  const syncedSet = new Set<OfflineEntityType>();
  const createdInCycle = new Set<string>();
  const result: SyncCycleResult = {
    processed: 0,
    succeeded: 0,
    conflicts: 0,
    failed: 0,
    syncedEntityTypes: [],
    stoppedOnAuthError: false,
    stoppedOffline: false,
  };

  if (!isOnline) {
    result.stoppedOffline = true;
    return result;
  }

  const sqlReadStart = Date.now();
  const allItems = await listQueueItems(db, userId);
  logSyncTiming('queue_loaded', {
    count: allItems.length,
    sqliteMs: Date.now() - sqlReadStart,
  });

  for (const item of allItems) {
    const isForce = forceOverwriteIds?.has(item.id) ?? false;
    if (item.status === 'conflict' && !isForce) continue;
    if (item.status === 'failed' && !includeFailed && !isForce) continue;
    if (
      item.status === 'pending' &&
      !isForce &&
      item.next_retry_at &&
      new Date(item.next_retry_at).getTime() > now.getTime()
    ) {
      continue;
    }

    result.processed++;
    const opStart = Date.now();
    await db.runAsync(`UPDATE sync_queue SET status = 'processing', updated_at = ? WHERE id = ?;`, [
      now.toISOString(),
      item.id,
    ]);

    try {
      const outcome = await executeQueueItem(
        db,
        userId,
        item,
        client,
        isForce,
        createdInCycle,
      );
      if (outcome === 'conflict') {
        result.conflicts++;
      } else {
        await db.runAsync('DELETE FROM sync_queue WHERE id = ?;', [item.id]);
        result.succeeded++;
        syncedSet.add(item.entity_type);
      }
      logSyncTiming('op_done', {
        entityType: item.entity_type,
        operation: item.operation,
        outcome,
        durationMs: Date.now() - opStart,
      });
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 401) {
        await db.runAsync(
          `UPDATE sync_queue SET status = 'pending', last_error = ?, updated_at = ? WHERE id = ?;`,
          ['Session expired. Sign in again to resume sync.', now.toISOString(), item.id],
        );
        result.stoppedOnAuthError = true;
        break;
      }

      if (err instanceof NetworkRequestError) {
        await db.runAsync(
          `UPDATE sync_queue SET status = 'pending', last_error = ?, updated_at = ? WHERE id = ?;`,
          [err.message, now.toISOString(), item.id],
        );
        result.stoppedOffline = true;
        break;
      }

      const nextRetryCount = item.retry_count + 1;
      const transient = isTransientError(err);
      const exhausted = !transient || nextRetryCount >= MAX_SYNC_RETRIES;
      const nextRetryAt = exhausted
        ? null
        : new Date(now.getTime() + computeBackoffMs(nextRetryCount)).toISOString();
      const errMsg = err instanceof Error ? err.message : 'Sync failed';

      await db.runAsync(
        `UPDATE sync_queue
         SET status = ?, retry_count = ?, next_retry_at = ?, last_error = ?, updated_at = ?
         WHERE id = ?;`,
        [
          exhausted ? 'failed' : 'pending',
          nextRetryCount,
          nextRetryAt,
          errMsg,
          now.toISOString(),
          item.id,
        ],
      );

      if (exhausted) {
        await db.runAsync(
          `UPDATE cached_entities SET sync_status = 'failed' WHERE user_id = ? AND entity_type = ? AND id = ?;`,
          [userId, item.entity_type, item.entity_id],
        );
        result.failed++;
      }
    }
  }

  result.syncedEntityTypes = Array.from(syncedSet);

  if (result.succeeded > 0 && !result.stoppedOnAuthError && !result.stoppedOffline) {
    await setSyncMeta(db, `last_successful_sync_at:${userId}`, now.toISOString());
  }

  logSyncTiming('cycle_complete', {
    processed: result.processed,
    succeeded: result.succeeded,
    conflicts: result.conflicts,
    failed: result.failed,
    durationMs: Date.now() - cycleStart,
  });

  return result;
}

export async function resolveConflictKeepServer(
  db: SqliteExecutor,
  userId: string,
  queueItem: SyncQueueRow,
): Promise<void> {
  if (queueItem.server_snapshot_json) {
    const serverObj = JSON.parse(queueItem.server_snapshot_json) as {
      id: string;
      updatedAt?: string;
    };
    await upsertLocalEntity(
      db,
      userId,
      queueItem.entity_type,
      serverObj,
      'synced',
      null,
      serverObj.updatedAt ?? null,
    );
  }
  await db.runAsync('DELETE FROM sync_queue WHERE id = ?;', [queueItem.id]);
}

export async function discardFailedQueueItem(
  db: SqliteExecutor,
  userId: string,
  queueItem: SyncQueueRow,
): Promise<void> {
  await db.runAsync('DELETE FROM sync_queue WHERE id = ?;', [queueItem.id]);
  if (queueItem.operation === 'create') {
    await db.runAsync('DELETE FROM cached_entities WHERE user_id = ? AND entity_type = ? AND id = ?;', [
      userId,
      queueItem.entity_type,
      queueItem.entity_id,
    ]);
  } else {
    await db.runAsync(
      `UPDATE cached_entities SET sync_status = 'synced' WHERE user_id = ? AND entity_type = ? AND id = ?;`,
      [userId, queueItem.entity_type, queueItem.entity_id],
    );
  }
}
