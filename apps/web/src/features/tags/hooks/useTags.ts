import type { CreateTagRequest, UpdateTagRequest } from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { taskKeys } from '../../tasks/services/task.service';
import { tagKeys, tagService } from '../services/tag.service';

export function useTagsList() {
  return useQuery({
    queryKey: tagKeys.list(),
    queryFn: () => tagService.list(),
  });
}

export function useCreateTag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTagRequest) => tagService.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.all });
    },
  });
}

export function useUpdateTag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTagRequest }) =>
      tagService.update(id, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useDeleteTag() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => tagService.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: tagKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}
