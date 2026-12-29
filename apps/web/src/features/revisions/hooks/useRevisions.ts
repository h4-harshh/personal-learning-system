import type {
  CreateRevisionScheduleRequest,
  ListRevisionsQuery,
  RescheduleRevisionRequest,
} from '@pls/shared-types';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { revisionKeys, revisionService } from '../services/revision.service';

export function useRevisionsList(
  query: ListRevisionsQuery,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: revisionKeys.list(query),
    queryFn: () => revisionService.list(query),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
  });
}

export function useCreateRevisionSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRevisionScheduleRequest) => revisionService.createSchedule(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useCompleteRevision() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => revisionService.complete(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useCancelRevision() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => revisionService.cancel(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useRescheduleRevision() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: RescheduleRevisionRequest }) =>
      revisionService.reschedule(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}
