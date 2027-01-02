export type OfflineEntityType =
  | 'task'
  | 'folder'
  | 'tag'
  | 'roadmap'
  | 'roadmap_node'
  | 'note'
  | 'revision';

export type SyncEntityStatus = 'synced' | 'pending' | 'failed' | 'conflict';
export type QueueOperationType = 'create' | 'update' | 'delete';
export type QueueItemStatus = 'pending' | 'processing' | 'failed' | 'conflict';

export interface SqliteMigration {
  version: number;
  statements: string[];
}

export const OFFLINE_SCHEMA_VERSION = 1;

export const OFFLINE_MIGRATIONS: SqliteMigration[] = [
  {
    version: 1,
    statements: [
      `CREATE TABLE IF NOT EXISTS cached_entities (
        entity_type TEXT NOT NULL,
        id TEXT NOT NULL,
        server_id TEXT,
        user_id TEXT NOT NULL,
        parent_scope_id TEXT,
        data_json TEXT NOT NULL,
        server_updated_at TEXT,
        local_updated_at TEXT NOT NULL,
        sync_status TEXT NOT NULL DEFAULT 'synced',
        is_deleted INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (entity_type, id)
      );`,
      `CREATE INDEX IF NOT EXISTS idx_cached_entities_user_type
        ON cached_entities (user_id, entity_type, is_deleted);`,
      `CREATE TABLE IF NOT EXISTS sync_queue (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        operation TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        base_updated_at TEXT,
        dedupe_key TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        retry_count INTEGER NOT NULL DEFAULT 0,
        next_retry_at TEXT,
        last_error TEXT,
        server_snapshot_json TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );`,
      `CREATE INDEX IF NOT EXISTS idx_sync_queue_user_status
        ON sync_queue (user_id, status, created_at);`,
      `CREATE TABLE IF NOT EXISTS id_mappings (
        user_id TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        local_id TEXT NOT NULL,
        server_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, entity_type, local_id)
      );`,
      `CREATE TABLE IF NOT EXISTS sync_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );`,
    ],
  },
];
