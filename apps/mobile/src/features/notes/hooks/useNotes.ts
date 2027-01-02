import type { CreateNoteRequest, ListNotesQuery, Note, UpdateNoteRequest } from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { getOfflineDb } from '../../offline/db/offline-db';
import {
  createLocalEntityId,
  enqueueSyncOperation,
  getCachedEntities,
  getCachedEntityById,
  markLocalEntityDeleted,
  upsertCachedEntities,
  upsertLocalEntity,
} from '../../offline/db/offline-repository';
import {
  filterNotesOffline,
  getActiveUserId,
  readThroughCacheEntity,
} from '../../offline/hooks/offline-query-helpers';
import { refreshSyncStatus } from '../../offline/hooks/useOfflineSync';
import { useSyncStore } from '../../offline/store/sync-store';

export const noteKeys = {
  all: ['notes'] as const,
  lists: () => [...noteKeys.all, 'list'] as const,
  list: (query: ListNotesQuery) => [...noteKeys.lists(), query] as const,
  detail: (id: string) => [...noteKeys.all, 'detail', id] as const,
};

export function useNotesList(query: ListNotesQuery) {
  return useQuery({
    queryKey: noteKeys.list(query),
    queryFn: async () => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.listNotes(query)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertCachedEntities(db, userId, 'note', res.items);
            const cached = await getCachedEntities<Note>(db, userId, 'note');
            const unsynced = cached.items.filter((n) => {
              const st = cached.syncStatusById[n.id];
              return st && st !== 'synced';
            });
            if (unsynced.length > 0) {
              const mergedMap = new Map<string, Note>();
              for (const item of res.items) mergedMap.set(item.id, item);
              for (const item of unsynced) mergedMap.set(item.id, item);
              return filterNotesOffline(Array.from(mergedMap.values()), query);
            }
          }
          return res;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) {
        return { items: [], meta: { page: 1, limit: query.limit ?? 20, total: 0, totalPages: 1 } };
      }
      const db = await getOfflineDb();
      const cached = await getCachedEntities<Note>(db, userId, 'note');
      return filterNotesOffline(cached.items, query);
    },
  });
}

export function useNoteDetail(id: string) {
  return useQuery({
    queryKey: noteKeys.detail(id),
    enabled: id.length > 0,
    queryFn: () =>
      readThroughCacheEntity<Note>('note', id, async () => (await apiClient.getNote(id)).data),
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateNoteRequest): Promise<Note> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const created = (await apiClient.createNote(input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'note', created, 'synced', null, created.updatedAt);
          }
          return created;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot create note offline without user.');
      const nowIso = new Date().toISOString();
      const localNote: Note = {
        id: createLocalEntityId('local-note'),
        userId,
        title: input.title,
        content: input.content ?? '',
        taskId: input.taskId ?? null,
        roadmapNodeId: input.roadmapNodeId ?? null,
        folderIds: input.folderIds ?? [],
        tagIds: input.tagIds ?? [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const db = await getOfflineDb();
      await upsertLocalEntity(db, userId, 'note', localNote, 'pending');
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'note',
        operation: 'create',
        entityId: localNote.id,
        payload: input as unknown as Record<string, unknown>,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return localNote;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
    },
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateNoteRequest }): Promise<Note> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const updated = (await apiClient.updateNote(id, input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'note', updated, 'synced', null, updated.updatedAt);
          }
          return updated;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot update note offline without user.');
      const db = await getOfflineDb();
      const cachedEntry = await getCachedEntityById<Note>(db, userId, 'note', id);
      const existing =
        cachedEntry?.item ??
        queryClient.getQueryData<Note>(noteKeys.detail(id));

      if (!existing) {
        throw new NetworkRequestError('Note not available in offline cache.');
      }

      const baseServerUpdatedAt = cachedEntry?.serverUpdatedAt ?? existing.updatedAt;
      const nowIso = new Date().toISOString();
      const updatedNote: Note = {
        ...existing,
        ...input,
        updatedAt: nowIso,
      };

      await upsertLocalEntity(db, userId, 'note', updatedNote, 'pending', null, baseServerUpdatedAt);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'note',
        operation: 'update',
        entityId: id,
        payload: input as unknown as Record<string, unknown>,
        baseUpdatedAt: baseServerUpdatedAt,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return updatedNote;
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(noteKeys.detail(updated.id), updated);
      void queryClient.invalidateQueries({ queryKey: noteKeys.lists() });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.deleteNote(id)).data;
          if (userId) {
            const db = await getOfflineDb();
            await markLocalEntityDeleted(db, userId, 'note', id);
          }
          return res;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot delete note offline without user.');
      const db = await getOfflineDb();
      await markLocalEntityDeleted(db, userId, 'note', id);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'note',
        operation: 'delete',
        entityId: id,
        payload: {},
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return { deleted: true, id };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
    },
  });
}
