import type { SqliteExecutor } from './offline-db';
import type {
  OfflineEntityType,
  QueueItemStatus,
  QueueOperationType,
  SyncEntityStatus,
} from './schema';

export interface CachedEntityRow {
  entity_type: OfflineEntityType;
  id: string;
  server_id: string | null;
  user_id: string;
  parent_scope_id: string | null;
  data_json: string;
  server_updated_at: string | null;
  local_updated_at: string;
  sync_status: SyncEntityStatus;
  is_deleted: number;
}

export interface SyncQueueRow {
  id: string;
  user_id: string;
  entity_type: OfflineEntityType;
  operation: QueueOperationType;
  entity_id: string;
  payload_json: string;
  base_updated_at: string | null;
  dedupe_key: string;
  status: QueueItemStatus;
  retry_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  server_snapshot_json: string | null;
  created_at: string;
  updated_at: string;
}

export interface CachedEntityResult<T> {
  items: T[];
  syncStatusById: Record<string, SyncEntityStatus>;
}

export function createLocalEntityId(prefix = 'local'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function isLocalEntityId(id: string): boolean {
  return id.startsWith('local-');
}

export async function upsertCachedEntities<T extends { id: string; updatedAt?: string }>(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  items: T[],
  parentScopeId: string | null = null,
): Promise<void> {
  if (items.length === 0) return;
  const nowIso = new Date().toISOString();

  await db.execAsync('BEGIN IMMEDIATE;');
  try {
    for (const item of items) {
      await db.runAsync(
        `INSERT INTO cached_entities (
          entity_type, id, server_id, user_id, parent_scope_id,
          data_json, server_updated_at, local_updated_at, sync_status, is_deleted
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', 0)
        ON CONFLICT(entity_type, id) DO UPDATE SET
          server_id = excluded.server_id,
          parent_scope_id = COALESCE(excluded.parent_scope_id, cached_entities.parent_scope_id),
          data_json = excluded.data_json,
          server_updated_at = excluded.server_updated_at,
          local_updated_at = excluded.local_updated_at,
          sync_status = 'synced',
          is_deleted = 0
        WHERE cached_entities.sync_status = 'synced';`,
        [
          entityType,
          item.id,
          item.id,
          userId,
          parentScopeId,
          JSON.stringify(item),
          item.updatedAt ?? nowIso,
          nowIso,
        ],
      );
    }
    await db.execAsync('COMMIT;');
  } catch (err) {
    try {
      await db.execAsync('ROLLBACK;');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}

export async function upsertLocalEntity<T extends { id: string; updatedAt?: string }>(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  item: T,
  syncStatus: SyncEntityStatus,
  parentScopeId: string | null = null,
  serverUpdatedAt: string | null = null,
): Promise<void> {
  const nowIso = new Date().toISOString();
  const serverId = isLocalEntityId(item.id) ? null : item.id;

  await db.runAsync(
    `INSERT INTO cached_entities (
      entity_type, id, server_id, user_id, parent_scope_id,
      data_json, server_updated_at, local_updated_at, sync_status, is_deleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(entity_type, id) DO UPDATE SET
      server_id = COALESCE(excluded.server_id, cached_entities.server_id),
      parent_scope_id = COALESCE(excluded.parent_scope_id, cached_entities.parent_scope_id),
      data_json = excluded.data_json,
      server_updated_at = COALESCE(excluded.server_updated_at, cached_entities.server_updated_at),
      local_updated_at = excluded.local_updated_at,
      sync_status = excluded.sync_status,
      is_deleted = 0;`,
    [
      entityType,
      item.id,
      serverId,
      userId,
      parentScopeId,
      JSON.stringify(item),
      serverUpdatedAt ?? item.updatedAt ?? null,
      nowIso,
      syncStatus,
    ],
  );
}

export async function getCachedEntities<T>(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  parentScopeId?: string | null,
): Promise<CachedEntityResult<T>> {
  const rows = parentScopeId
    ? await db.getAllAsync<CachedEntityRow>(
        `SELECT * FROM cached_entities
         WHERE user_id = ? AND entity_type = ? AND parent_scope_id = ? AND is_deleted = 0
         ORDER BY local_updated_at DESC;`,
        [userId, entityType, parentScopeId],
      )
    : await db.getAllAsync<CachedEntityRow>(
        `SELECT * FROM cached_entities
         WHERE user_id = ? AND entity_type = ? AND is_deleted = 0
         ORDER BY local_updated_at DESC;`,
        [userId, entityType],
      );

  const items: T[] = [];
  const syncStatusById: Record<string, SyncEntityStatus> = {};

  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.data_json) as T;
      items.push(parsed);
      syncStatusById[row.id] = row.sync_status;
    } catch {
      // Skip corrupted JSON row
    }
  }

  return { items, syncStatusById };
}

export async function getCachedEntityById<T>(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  id: string,
): Promise<{ item: T; syncStatus: SyncEntityStatus; serverUpdatedAt: string | null } | null> {
  const mappedId = (await resolveServerId(db, userId, entityType, id)) ?? id;
  const row = await db.getFirstAsync<CachedEntityRow>(
    `SELECT * FROM cached_entities
     WHERE user_id = ? AND entity_type = ? AND (id = ? OR server_id = ?) AND is_deleted = 0;`,
    [userId, entityType, mappedId, mappedId],
  );
  if (!row) return null;
  try {
    return {
      item: JSON.parse(row.data_json) as T,
      syncStatus: row.sync_status,
      serverUpdatedAt: row.server_updated_at,
    };
  } catch {
    return null;
  }
}

export async function markLocalEntityDeleted(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  id: string,
): Promise<void> {
  await db.runAsync(
    `UPDATE cached_entities SET is_deleted = 1, local_updated_at = ?
     WHERE user_id = ? AND entity_type = ? AND id = ?;`,
    [new Date().toISOString(), userId, entityType, id],
  );
}

export async function enqueueSyncOperation(
  db: SqliteExecutor,
  input: {
    userId: string;
    entityType: OfflineEntityType;
    operation: QueueOperationType;
    entityId: string;
    payload: Record<string, unknown>;
    baseUpdatedAt?: string | null;
  },
): Promise<string | null> {
  const nowIso = new Date().toISOString();

  // If deleting a record that was only created offline and never synced,
  // cancel its pending queue items instead of sending create+delete to the server.
  if (input.operation === 'delete' && isLocalEntityId(input.entityId)) {
    const mapped = await resolveServerId(
      db,
      input.userId,
      input.entityType,
      input.entityId,
    );
    if (!mapped) {
      await db.runAsync(
        `DELETE FROM sync_queue WHERE user_id = ? AND entity_type = ? AND entity_id = ?;`,
        [input.userId, input.entityType, input.entityId],
      );
      return null;
    }
  }

  // Coalesce consecutive pending updates for the same entity to prevent duplicate queue entries
  if (input.operation === 'update') {
    const existingPendingUpdate = await db.getFirstAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue
       WHERE user_id = ? AND entity_type = ? AND entity_id = ? AND operation = 'update' AND status = 'pending'
       ORDER BY created_at DESC LIMIT 1;`,
      [input.userId, input.entityType, input.entityId],
    );

    if (existingPendingUpdate) {
      const prevPayload = JSON.parse(existingPendingUpdate.payload_json) as Record<
        string,
        unknown
      >;
      const mergedPayload = { ...prevPayload, ...input.payload };
      await db.runAsync(
        `UPDATE sync_queue SET payload_json = ?, updated_at = ? WHERE id = ?;`,
        [JSON.stringify(mergedPayload), nowIso, existingPendingUpdate.id],
      );
      return existingPendingUpdate.id;
    }
  }

  const dedupeKey = `${input.entityType}:${input.entityId}:${input.operation}`;
  if (input.operation === 'create') {
    const existingCreate = await db.getFirstAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE user_id = ? AND dedupe_key = ? AND status IN ('pending', 'processing');`,
      [input.userId, dedupeKey],
    );
    if (existingCreate) {
      return existingCreate.id;
    }
  }

  const queueId = createLocalEntityId('op');
  await db.runAsync(
    `INSERT INTO sync_queue (
      id, user_id, entity_type, operation, entity_id, payload_json,
      base_updated_at, dedupe_key, status, retry_count, next_retry_at,
      last_error, server_snapshot_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, NULL, NULL, NULL, ?, ?);`,
    [
      queueId,
      input.userId,
      input.entityType,
      input.operation,
      input.entityId,
      JSON.stringify(input.payload),
      input.baseUpdatedAt ?? null,
      dedupeKey,
      nowIso,
      nowIso,
    ],
  );

  return queueId;
}

export async function listQueueItems(
  db: SqliteExecutor,
  userId: string,
): Promise<SyncQueueRow[]> {
  return db.getAllAsync<SyncQueueRow>(
    `SELECT * FROM sync_queue WHERE user_id = ? ORDER BY created_at ASC;`,
    [userId],
  );
}

export async function getQueueCounts(
  db: SqliteExecutor,
  userId: string,
): Promise<{ pending: number; failed: number; conflict: number }> {
  const rows = await db.getAllAsync<{ status: QueueItemStatus; count: number }>(
    `SELECT status, COUNT(*) as count FROM sync_queue WHERE user_id = ? GROUP BY status;`,
    [userId],
  );
  let pending = 0;
  let failed = 0;
  let conflict = 0;
  for (const row of rows) {
    if (row.status === 'pending' || row.status === 'processing') pending += Number(row.count);
    else if (row.status === 'failed') failed += Number(row.count);
    else if (row.status === 'conflict') conflict += Number(row.count);
  }
  return { pending, failed, conflict };
}

export async function saveIdMapping(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  localId: string,
  serverId: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO id_mappings (user_id, entity_type, local_id, server_id, created_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, entity_type, local_id) DO UPDATE SET server_id = excluded.server_id;`,
    [userId, entityType, localId, serverId, new Date().toISOString()],
  );
}

export async function resolveServerId(
  db: SqliteExecutor,
  userId: string,
  entityType: OfflineEntityType,
  id: string,
): Promise<string | null> {
  if (!isLocalEntityId(id)) return id;
  const row = await db.getFirstAsync<{ server_id: string }>(
    `SELECT server_id FROM id_mappings WHERE user_id = ? AND entity_type = ? AND local_id = ?;`,
    [userId, entityType, id],
  );
  return row?.server_id ?? null;
}

export async function setSyncMeta(
  db: SqliteExecutor,
  key: string,
  value: string,
): Promise<void> {
  await db.runAsync(
    `INSERT INTO sync_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value;`,
    [key, value],
  );
}

export async function getSyncMeta(
  db: SqliteExecutor,
  key: string,
): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM sync_meta WHERE key = ?;',
    [key],
  );
  return row?.value ?? null;
}

export async function clearUserOfflineData(
  db: SqliteExecutor,
  userId: string,
): Promise<void> {
  await db.runAsync('DELETE FROM cached_entities WHERE user_id = ?;', [userId]);
  await db.runAsync('DELETE FROM sync_queue WHERE user_id = ?;', [userId]);
  await db.runAsync('DELETE FROM id_mappings WHERE user_id = ?;', [userId]);
}
