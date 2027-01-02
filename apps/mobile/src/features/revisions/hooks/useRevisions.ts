import type {
  CreateRevisionScheduleRequest,
  ListRevisionsQuery,
  PaginatedResponse,
  RescheduleRevisionRequest,
  Revision,
  UpdatePreferencesRequest,
} from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { useAuthStore } from '../../../store/auth';
import { getOfflineDb } from '../../offline/db/offline-db';
import {
  getCachedEntities,
  upsertCachedEntities,
  upsertLocalEntity,
} from '../../offline/db/offline-repository';
import { getActiveUserId } from '../../offline/hooks/offline-query-helpers';
import { useSyncStore } from '../../offline/store/sync-store';

export const revisionKeys = {
  all: ['revisions'] as const,
  lists: () => [...revisionKeys.all, 'list'] as const,
  list: (query: ListRevisionsQuery) => [...revisionKeys.lists(), query] as const,
};

export function filterRevisionsOffline(
  revisions: Revision[],
  query: ListRevisionsQuery,
): PaginatedResponse<Revision> {
  const searchLower = query.search?.trim().toLowerCase();
  const filtered = revisions.filter((r) => {
    if (query.status && r.status !== query.status) return false;
    if (query.sourceType && r.sourceType !== query.sourceType) return false;
    if (query.taskId && r.taskId !== query.taskId) return false;
    if (query.roadmapNodeId && r.roadmapNodeId !== query.roadmapNodeId) return false;
    if (query.dueAfter && r.scheduledDate < query.dueAfter) return false;
    if (query.dueBefore && r.scheduledDate > query.dueBefore) return false;
    if (searchLower && !r.sourceTitle.toLowerCase().includes(searchLower)) return false;
    return true;
  });

  filtered.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  const page = query.page ?? 1;
  const limit = query.limit ?? 20;
  const start = (page - 1) * limit;
  return {
    items: filtered.slice(start, start + limit),
    meta: {
      page,
      limit,
      total: filtered.length,
      totalPages: Math.max(1, Math.ceil(filtered.length / limit)),
    },
  };
}

export function useRevisionsList(
  query: ListRevisionsQuery,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: revisionKeys.list(query),
    queryFn: async () => {
      const userId = getActiveUserId();
      const isOnline = useSyncStore.getState().isOnline;

      if (isOnline) {
        try {
          const res = (await apiClient.listRevisions(query)).data;
          if (userId) {
            const db = await getOfflineDb();
            await upsertCachedEntities(db, userId, 'revision', res.items);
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
      const cached = await getCachedEntities<Revision>(db, userId, 'revision');
      return filterRevisionsOffline(cached.items, query);
    },
    enabled: options?.enabled ?? true,
  });
}

export function useCreateRevisionSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateRevisionScheduleRequest) =>
      (await apiClient.createRevisionSchedule(input)).data,
    onSuccess: async (created) => {
      const userId = getActiveUserId();
      if (userId) {
        const db = await getOfflineDb();
        await upsertLocalEntity(db, userId, 'revision', created, 'synced', null, created.updatedAt);
      }
      await queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useCompleteRevision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.completeRevision(id)).data,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: revisionKeys.all });
      const previousLists = queryClient.getQueriesData<PaginatedResponse<Revision>>({
        queryKey: revisionKeys.lists(),
      });
      const nowIso = new Date().toISOString();

      queryClient.setQueriesData<PaginatedResponse<Revision>>(
        { queryKey: revisionKeys.lists() },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((rev) =>
              rev.id === id
                ? { ...rev, status: 'completed', completedAt: nowIso }
                : rev,
            ),
          };
        },
      );

      return { previousLists };
    },
    onError: (_err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useCancelRevision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.cancelRevision(id)).data,
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: revisionKeys.all });
      const previousLists = queryClient.getQueriesData<PaginatedResponse<Revision>>({
        queryKey: revisionKeys.lists(),
      });

      queryClient.setQueriesData<PaginatedResponse<Revision>>(
        { queryKey: revisionKeys.lists() },
        (old) => {
          if (!old) return old;
          return {
            ...old,
            items: old.items.map((rev) =>
              rev.id === id ? { ...rev, status: 'cancelled' } : rev,
            ),
          };
        },
      );

      return { previousLists };
    },
    onError: (_err, _id, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useRescheduleRevision() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: RescheduleRevisionRequest }) =>
      (await apiClient.rescheduleRevision(id, input)).data,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useUpdatePreferences() {
  return useMutation({
    mutationFn: async (input: UpdatePreferencesRequest) =>
      (await apiClient.updatePreferences(input)).data,
    onSuccess: (preferences) => {
      const state = useAuthStore.getState();
      if (state.user && state.accessToken) {
        state.setSession({ ...state.user, preferences }, state.accessToken);
      }
    },
  });
}
