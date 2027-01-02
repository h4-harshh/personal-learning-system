import type {
  CreateTaskRequest,
  ListTasksQuery,
  PaginatedResponse,
  Task,
  UpdateTaskRequest,
} from '@pls/shared-types';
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
  filterTasksOffline,
  getActiveUserId,
  readThroughCacheEntity,
} from '../../offline/hooks/offline-query-helpers';
import { refreshSyncStatus } from '../../offline/hooks/useOfflineSync';
import { useSyncStore } from '../../offline/store/sync-store';

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (query: ListTasksQuery) => [...taskKeys.lists(), query] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string) => [...taskKeys.details(), id] as const,
};

export function useTasksList(query: ListTasksQuery) {
  return useQuery({
    queryKey: taskKeys.list(query),
    queryFn: async () => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.listTasks(query)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertCachedEntities(db, userId, 'task', res.items);
            const cached = await getCachedEntities<Task>(db, userId, 'task');
            const unsynced = cached.items.filter((t) => {
              const st = cached.syncStatusById[t.id];
              return st && st !== 'synced';
            });
            if (unsynced.length > 0) {
              const mergedMap = new Map<string, Task>();
              for (const item of res.items) mergedMap.set(item.id, item);
              for (const item of unsynced) mergedMap.set(item.id, item);
              const merged = filterTasksOffline(Array.from(mergedMap.values()), query);
              return merged;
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
      const cached = await getCachedEntities<Task>(db, userId, 'task');
      return filterTasksOffline(cached.items, query);
    },
  });
}

export function useTaskDetail(id: string) {
  return useQuery({
    queryKey: taskKeys.detail(id),
    enabled: id.length > 0,
    queryFn: () =>
      readThroughCacheEntity<Task>('task', id, async () => (await apiClient.getTask(id)).data),
  });
}

export function useCreateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateTaskRequest): Promise<Task> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const created = (await apiClient.createTask(input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'task', created, 'synced', null, created.updatedAt);
          }
          return created;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot create task offline without user.');
      const nowIso = new Date().toISOString();
      const localTask: Task = {
        id: createLocalEntityId('local-task'),
        userId,
        title: input.title,
        description: input.description,
        status: input.status ?? 'todo',
        priority: input.priority ?? 'medium',
        startDate: input.startDate ?? null,
        dueDate: input.dueDate ?? null,
        estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
        actualDurationMinutes: input.actualDurationMinutes ?? null,
        recurrence: input.recurrence ?? null,
        completedAt: input.status === 'completed' ? nowIso : null,
        folderIds: input.folderIds ?? [],
        tagIds: input.tagIds ?? [],
        roadmapNodeIds: input.roadmapNodeIds ?? [],
        position: input.position ?? 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const db = await getOfflineDb();
      await upsertLocalEntity(db, userId, 'task', localTask, 'pending');
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'task',
        operation: 'create',
        entityId: localTask.id,
        payload: input as unknown as Record<string, unknown>,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return localTask;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: UpdateTaskRequest }): Promise<Task> => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const updated = (await apiClient.updateTask(id, input)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertLocalEntity(db, userId, 'task', updated, 'synced', null, updated.updatedAt);
          }
          return updated;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot update task offline without user.');
      const db = await getOfflineDb();
      const cachedEntry = await getCachedEntityById<Task>(db, userId, 'task', id);
      const existing =
        cachedEntry?.item ??
        queryClient.getQueryData<Task>(taskKeys.detail(id));

      if (!existing) {
        throw new NetworkRequestError('Task not available in offline cache.');
      }

      const baseServerUpdatedAt = cachedEntry?.serverUpdatedAt ?? existing.updatedAt;
      const nowIso = new Date().toISOString();
      const nextStatus = input.status ?? existing.status;
      const updatedTask: Task = {
        ...existing,
        ...input,
        description:
          input.description === null ? undefined : (input.description ?? existing.description),
        status: nextStatus,
        completedAt:
          input.status === 'completed' && existing.status !== 'completed'
            ? nowIso
            : input.status && input.status !== 'completed'
              ? null
              : existing.completedAt,
        updatedAt: nowIso,
      };

      await upsertLocalEntity(db, userId, 'task', updatedTask, 'pending', null, baseServerUpdatedAt);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'task',
        operation: 'update',
        entityId: id,
        payload: input as unknown as Record<string, unknown>,
        baseUpdatedAt: baseServerUpdatedAt,
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return updatedTask;
    },
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.all });

      const previousLists = queryClient.getQueriesData<PaginatedResponse<Task>>({
        queryKey: taskKeys.lists(),
      });
      const previousDetail = queryClient.getQueryData<Task>(taskKeys.detail(id));

      queryClient.setQueriesData<PaginatedResponse<Task>>(
        { queryKey: taskKeys.lists() },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((t) =>
              t.id === id
                ? {
                    ...t,
                    ...input,
                    description:
                      input.description === null ? undefined : (input.description ?? t.description),
                  }
                : t,
            ),
          };
        },
      );

      if (previousDetail) {
        queryClient.setQueryData<Task>(taskKeys.detail(id), {
          ...previousDetail,
          ...input,
          description:
            input.description === null
              ? undefined
              : (input.description ?? previousDetail.description),
        });
      }

      return { previousLists, previousDetail };
    },
    onError: (_err, { id }, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
      if (context?.previousDetail) {
        queryClient.setQueryData(taskKeys.detail(id), context.previousDetail);
      }
    },
    onSettled: (_data, _err, { id }) => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.detail(id) });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.deleteTask(id)).data;
          if (userId) {
            const db = await getOfflineDb();
            await markLocalEntityDeleted(db, userId, 'task', id);
          }
          return res;
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      if (!userId) throw new NetworkRequestError('Cannot delete task offline without user.');
      const db = await getOfflineDb();
      await markLocalEntityDeleted(db, userId, 'task', id);
      await enqueueSyncOperation(db, {
        userId,
        entityType: 'task',
        operation: 'delete',
        entityId: id,
        payload: {},
      });
      await refreshSyncStatus();
      useSyncStore.getState().bumpLocalVersion();
      return { deleted: true, id };
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}
