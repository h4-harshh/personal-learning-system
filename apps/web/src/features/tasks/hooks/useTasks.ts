import type {
  CreateTaskRequest,
  ListTasksQuery,
  PaginatedResponse,
  Task,
  UpdateTaskRequest,
} from '@pls/shared-types';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { folderKeys, folderService } from '../../folders/services/folder.service';
import { revisionKeys } from '../../revisions/services/revision.service';
import { roadmapKeys } from '../../roadmaps/services/roadmap.service';
import { tagKeys, tagService } from '../../tags/services/tag.service';
import { taskKeys, taskService } from '../services/task.service';

export function useTasksList(query: ListTasksQuery) {
  return useQuery({
    queryKey: taskKeys.list(query),
    queryFn: () => taskService.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useTaskDetail(id: string | null) {
  return useQuery({
    queryKey: taskKeys.detail(id ?? ''),
    queryFn: () => taskService.getById(id!),
    enabled: Boolean(id),
  });
}

export function useTaskTaxonomy() {
  const foldersQuery = useQuery({
    queryKey: folderKeys.list(),
    queryFn: () => folderService.list(),
  });

  const tagsQuery = useQuery({
    queryKey: tagKeys.list(),
    queryFn: () => tagService.list(),
  });

  return {
    folders: foldersQuery.data ?? [],
    tags: tagsQuery.data ?? [],
    isLoading: foldersQuery.isLoading || tagsQuery.isLoading,
  };
}

export function useCreateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateTaskRequest) => taskService.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
    },
  });
}

export function useUpdateTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateTaskRequest }) =>
      taskService.update(id, input),
    onMutate: async ({ id, input }) => {
      await queryClient.cancelQueries({ queryKey: taskKeys.lists() });

      const previousLists = queryClient.getQueriesData<PaginatedResponse<Task>>({
        queryKey: taskKeys.lists(),
      });

      queryClient.setQueriesData<PaginatedResponse<Task>>(
        { queryKey: taskKeys.lists() },
        (old) => {
          if (!old || !Array.isArray(old.items)) return old;
          return {
            ...old,
            items: old.items.map((task) => {
              if (task.id !== id) return task;
              const nextStatus = input.status ?? task.status;
              return {
                ...task,
                ...(input.title !== undefined ? { title: input.title } : {}),
                ...(input.priority !== undefined ? { priority: input.priority } : {}),
                status: nextStatus,
                completedAt:
                  nextStatus === 'completed'
                    ? (task.completedAt ?? new Date().toISOString())
                    : input.status !== undefined
                      ? null
                      : task.completedAt,
              };
            }),
          };
        },
      );

      return { previousLists };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousLists) {
        for (const [key, data] of context.previousLists) {
          queryClient.setQueryData(key, data);
        }
      }
    },
    onSettled: (_data, _err, { id }) => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}

export function useDeleteTask() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => taskService.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
    },
  });
}
