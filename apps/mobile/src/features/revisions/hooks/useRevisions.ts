import type {
  CreateRevisionScheduleRequest,
  ListRevisionsQuery,
  PaginatedResponse,
  RescheduleRevisionRequest,
  Revision,
  UpdatePreferencesRequest,
} from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/api';
import { useAuthStore } from '../../../store/auth';

export const revisionKeys = {
  all: ['revisions'] as const,
  lists: () => [...revisionKeys.all, 'list'] as const,
  list: (query: ListRevisionsQuery) => [...revisionKeys.lists(), query] as const,
};

export function useRevisionsList(
  query: ListRevisionsQuery,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: revisionKeys.list(query),
    queryFn: async () => (await apiClient.listRevisions(query)).data,
    enabled: options?.enabled ?? true,
  });
}

export function useCreateRevisionSchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateRevisionScheduleRequest) =>
      (await apiClient.createRevisionSchedule(input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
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
