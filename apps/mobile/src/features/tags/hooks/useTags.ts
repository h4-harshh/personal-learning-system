import type { CreateTagRequest, Tag, UpdateTagRequest } from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { getOfflineDb } from '../../offline/db/offline-db';
import {
  createLocalEntityId,
  enqueueSyncOperation,
  getCachedEntityById,
  markLocalEntityDeleted,
  upsertLocalEntity,
} from '../../offline/db/offline-repository';
import { getActiveUserId, readThroughCacheList } from '../../offline/hooks/offline-query-helpers';
import { refreshSyncStatus } from '../../offline/hooks/useOfflineSync';
import { useSyncStore } from '../../offline/store/sync-store';

export const tagKeys = {
  all: ['tags'] as const,
  list: () => [...tagKeys.all, 'list'] as const,
};

export function useTagsList() {
  return useQuery({
    queryKey: tagKeys.list(),
    queryFn: () => readThroughCacheList<Tag>('tag', async () => (await apiClient.listTags()).data),
  });
}

export function useCreateTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTagRequest): Promise<Tag> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const created = (await apiClient.createTag(input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'tag', created, 'synced', null, created.updatedAt);
          }
          return created;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot create tag offline without user.');
      const nowIso = new Date().toISOString();
      const localTag: Tag = {
        id: createLocalEntityId('local-tag'),
        userId,
        name: input.name,
        color: input.color,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const db = await getOfflineDb();
      await upsertLocalEntity(db, userId, 'tag', localTag, 'pending');
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'tag',
        operation: 'create',
        entityId: localTag.id,
        payload: input as unknown as Record<string, unknown>,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return localTag;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.all });
    },
  });
}

export function useUpdateTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateTagRequest }): Promise<Tag> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const updated = (await apiClient.updateTag(id, input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'tag', updated, 'synced', null, updated.updatedAt);
          }
          return updated;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot update tag offline without user.');
      const db = await getOfflineDb();
      const cachedEntry = await getCachedEntityById<Tag>(db, userId, 'tag', id);
      const existing = cachedEntry?.item;
      if (!existing) throw new NetworkRequestError('Tag not found in offline cache.');

      const baseServerUpdatedAt = cachedEntry?.serverUpdatedAt ?? existing.updatedAt;
      const updatedTag: Tag = {
        ...existing,
        ...input,
        color: input.color === null ? undefined : (input.color ?? existing.color),
        updatedAt: new Date().toISOString(),
      };
      await upsertLocalEntity(db, userId, 'tag', updatedTag, 'pending', null, baseServerUpdatedAt);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'tag',
        operation: 'update',
        entityId: id,
        payload: input as unknown as Record<string, unknown>,
        baseUpdatedAt: baseServerUpdatedAt,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return updatedTag;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useDeleteTag() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.deleteTag(id)).data;
          if (userId) {
            const db = await getOfflineDb();
            await markLocalEntityDeleted(db, userId, 'tag', id);
          }
          return res;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot delete tag offline without user.');
      const db = await getOfflineDb();
      await markLocalEntityDeleted(db, userId, 'tag', id);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'tag',
        operation: 'delete',
        entityId: id,
        payload: {},
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return { deleted: true, id };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
