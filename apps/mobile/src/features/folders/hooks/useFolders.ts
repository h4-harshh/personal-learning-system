import type { CreateFolderRequest, Folder, UpdateFolderRequest } from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { getOfflineDb } from '../../offline/db/offline-db';
import {
  createLocalEntityId,
  enqueueSyncOperation,
  getCachedEntities,
  getCachedEntityById,
  markLocalEntityDeleted,
  upsertLocalEntity,
} from '../../offline/db/offline-repository';
import {
  buildFolderTreeFromFlat,
  getActiveUserId,
  readThroughCacheList,
} from '../../offline/hooks/offline-query-helpers';
import { refreshSyncStatus } from '../../offline/hooks/useOfflineSync';
import { useSyncStore } from '../../offline/store/sync-store';

export const folderKeys = {
  all: ['folders'] as const,
  list: () => [...folderKeys.all, 'list'] as const,
  tree: () => [...folderKeys.all, 'tree'] as const,
};

export function useFoldersList() {
  return useQuery({
    queryKey: folderKeys.list(),
    queryFn: () =>
      readThroughCacheList<Folder>('folder', async () => (await apiClient.listFolders()).data),
  });
}

export function useFolderTree() {
  return useQuery({
    queryKey: folderKeys.tree(),
    queryFn: async () => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;
      if (isOnline) {
        try {
          return (await apiClient.listFolderTree()).data;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }
      if (!userId) return [];
      const db = await getOfflineDb();
      const cached = await getCachedEntities<Folder>(db, userId, 'folder');
      return buildFolderTreeFromFlat(cached.items);
    },
  });
}

export function useCreateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateFolderRequest): Promise<Folder> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const created = (await apiClient.createFolder(input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'folder', created, 'synced', null, created.updatedAt);
          }
          return created;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot create folder offline without user.');
      const nowIso = new Date().toISOString();
      const localFolder: Folder = {
        id: createLocalEntityId('local-folder'),
        userId,
        name: input.name,
        description: input.description,
        parentId: input.parentId ?? null,
        color: input.color,
        icon: input.icon,
        position: input.position ?? 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const db = await getOfflineDb();
      await upsertLocalEntity(db, userId, 'folder', localFolder, 'pending');
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'folder',
        operation: 'create',
        entityId: localFolder.id,
        payload: input as unknown as Record<string, unknown>,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return localFolder;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: folderKeys.all });
    },
  });
}

export function useUpdateFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateFolderRequest }): Promise<Folder> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const updated = (await apiClient.updateFolder(id, input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'folder', updated, 'synced', null, updated.updatedAt);
          }
          return updated;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot update folder offline without user.');
      const db = await getOfflineDb();
      const cachedEntry = await getCachedEntityById<Folder>(db, userId, 'folder', id);
      const existing = cachedEntry?.item;
      if (!existing) throw new NetworkRequestError('Folder not found in offline cache.');

      const baseServerUpdatedAt = cachedEntry?.serverUpdatedAt ?? existing.updatedAt;
      const updatedFolder: Folder = {
        ...existing,
        ...input,
        description:
          input.description === null ? undefined : (input.description ?? existing.description),
        color: input.color === null ? undefined : (input.color ?? existing.color),
        icon: input.icon === null ? undefined : (input.icon ?? existing.icon),
        updatedAt: new Date().toISOString(),
      };
      await upsertLocalEntity(db, userId, 'folder', updatedFolder, 'pending', null, baseServerUpdatedAt);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'folder',
        operation: 'update',
        entityId: id,
        payload: input as unknown as Record<string, unknown>,
        baseUpdatedAt: baseServerUpdatedAt,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return updatedFolder;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: folderKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useDeleteFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.deleteFolder(id)).data;
          if (userId) {
            const db = await getOfflineDb();
            await markLocalEntityDeleted(db, userId, 'folder', id);
          }
          return res;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot delete folder offline without user.');
      const db = await getOfflineDb();
      await markLocalEntityDeleted(db, userId, 'folder', id);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'folder',
        operation: 'delete',
        entityId: id,
        payload: {},
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return { deleted: true, id };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: folderKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
