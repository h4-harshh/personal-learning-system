import type {
  Folder,
  FolderTreeNode,
  ListNotesQuery,
  ListTasksQuery,
  Note,
  PaginatedResponse,
  Task,
} from '@pls/shared-types';
import { NetworkRequestError } from '../../../lib/api';
import { useAuthStore } from '../../../store/auth';
import { sortNotes } from '../../notes/utils/notes-helpers';
import { getOfflineDb } from '../db/offline-db';
import {
  getCachedEntities,
  getCachedEntityById,
  upsertCachedEntities,
} from '../db/offline-repository';
import type { OfflineEntityType, SyncEntityStatus } from '../db/schema';
import { useSyncStore } from '../store/sync-store';

export function isOfflineOrNetworkError(err: unknown): boolean {
  return !useSyncStore.getState().isOnline || err instanceof NetworkRequestError;
}

export function getActiveUserId(): string | null {
  return useAuthStore.getState().user?.id ?? null;
}

export async function readThroughCacheList<T extends { id: string; updatedAt?: string }>(
  entityType: OfflineEntityType,
  fetcher: () => Promise<T[]>,
  parentScopeId: string | null = null,
): Promise<T[]> {
  const userId = getActiveUserId();
  const isOnline = useSyncStore.getState().isOnline;

  if (isOnline) {
    try {
      const items = await fetcher();
      if (userId) {
        const db = await getOfflineDb();
        await upsertCachedEntities(db, userId, entityType, items, parentScopeId);
        // Merge any un-synced local records so pending offline creates/edits remain visible
        const cached = await getCachedEntities<T>(db, userId, entityType, parentScopeId);
        const byId = new Map<string, T>();
        for (const item of items) byId.set(item.id, item);
        for (const c of cached.items) {
          const st = cached.syncStatusById[c.id];
          if (st && st !== 'synced') {
            byId.set(c.id, c);
          }
        }
        return Array.from(byId.values());
      }
      return items;
    } catch (err) {
      if (!(err instanceof NetworkRequestError)) {
        throw err;
      }
    }
  }

  if (!userId) return [];
  const db = await getOfflineDb();
  const cached = await getCachedEntities<T>(db, userId, entityType, parentScopeId);
  return cached.items;
}

export async function readThroughCacheEntity<T extends { id: string; updatedAt?: string }>(
  entityType: OfflineEntityType,
  id: string,
  fetcher: () => Promise<T>,
  parentScopeId: string | null = null,
): Promise<T> {
  const userId = getActiveUserId();
  const isOnline = useSyncStore.getState().isOnline;

  if (userId) {
    const db = await getOfflineDb();
    const localHit = await getCachedEntityById<T>(db, userId, entityType, id);
    if (localHit && localHit.syncStatus !== 'synced') {
      return localHit.item;
    }
  }

  if (isOnline) {
    try {
      const item = await fetcher();
      if (userId) {
        const db = await getOfflineDb();
        await upsertCachedEntities(db, userId, entityType, [item], parentScopeId);
      }
      return item;
    } catch (err) {
      if (!(err instanceof NetworkRequestError)) {
        throw err;
      }
    }
  }

  if (userId) {
    const db = await getOfflineDb();
    const cached = await getCachedEntityById<T>(db, userId, entityType, id);
    if (cached) return cached.item;
  }

  throw new NetworkRequestError('Offline and item not found in local cache.');
}

export function filterTasksOffline(tasks: Task[], query: ListTasksQuery): PaginatedResponse<Task> {
  const searchLower = query.search?.trim().toLowerCase();
  const filtered = tasks.filter((t) => {
    if (query.status && t.status !== query.status) return false;
    if (query.priority && t.priority !== query.priority) return false;
    if (query.folderId && !t.folderIds.includes(query.folderId)) return false;
    if (query.tagId && !t.tagIds.includes(query.tagId)) return false;
    if (query.roadmapNodeId && !t.roadmapNodeIds.includes(query.roadmapNodeId)) return false;
    if (query.dueAfter && (!t.dueDate || t.dueDate < query.dueAfter)) return false;
    if (query.dueBefore && (!t.dueDate || t.dueDate > query.dueBefore)) return false;
    if (searchLower) {
      const inTitle = t.title.toLowerCase().includes(searchLower);
      const inDesc = (t.description ?? '').toLowerCase().includes(searchLower);
      if (!inTitle && !inDesc) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const dir = query.sortOrder === 'desc' ? -1 : 1;
    if (query.sortBy === 'dueDate') {
      return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999') * dir;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const start = (page - 1) * limit;
  const items = filtered.slice(start, start + limit);

  return {
    items,
    meta: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  };
}

export function filterNotesOffline(notes: Note[], query: ListNotesQuery): PaginatedResponse<Note> {
  const searchLower = query.search?.trim().toLowerCase();
  const filtered = notes.filter((n) => {
    if (query.taskId && n.taskId !== query.taskId) return false;
    if (query.roadmapNodeId && n.roadmapNodeId !== query.roadmapNodeId) return false;
    if (query.folderId && !n.folderIds.includes(query.folderId)) return false;
    if (query.tagId && !n.tagIds.includes(query.tagId)) return false;
    if (searchLower) {
      const inTitle = n.title.toLowerCase().includes(searchLower);
      const inContent = n.content.toLowerCase().includes(searchLower);
      if (!inTitle && !inContent) return false;
    }
    return true;
  });

  const sorted = sortNotes(filtered, 'newest');

  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const start = (page - 1) * limit;
  const items = sorted.slice(start, start + limit);

  return {
    items,
    meta: {
      page,
      limit,
      total: sorted.length,
      totalPages: Math.max(1, Math.ceil(sorted.length / limit)),
    },
  };
}

export function buildFolderTreeFromFlat(folders: Folder[]): FolderTreeNode[] {
  const map = new Map<string, FolderTreeNode>();
  for (const f of folders) {
    map.set(f.id, { ...f, children: [] });
  }
  const roots: FolderTreeNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export async function getEntitySyncStatusMap(
  entityType: OfflineEntityType,
): Promise<Record<string, SyncEntityStatus>> {
  const userId = getActiveUserId();
  if (!userId) return {};
  const db = await getOfflineDb();
  const cached = await getCachedEntities<{ id: string }>(db, userId, entityType);
  return cached.syncStatusById;
}
