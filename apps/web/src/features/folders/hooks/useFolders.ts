import type { CreateFolderRequest, UpdateFolderRequest } from '@pls/shared-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { taskKeys } from '../../tasks/services/task.service';
import { folderKeys, folderService } from '../services/folder.service';

export function useFoldersList() {
  return useQuery({
    queryKey: folderKeys.list(),
    queryFn: () => folderService.list(),
  });
}

export function useFoldersTree() {
  return useQuery({
    queryKey: folderKeys.tree(),
    queryFn: () => folderService.listTree(),
  });
}

export function useFolderDetail(id: string | undefined) {
  return useQuery({
    queryKey: folderKeys.detail(id ?? ''),
    queryFn: () => folderService.getById(id!),
    enabled: Boolean(id),
  });
}

export function useCreateFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateFolderRequest) => folderService.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: folderKeys.all });
    },
  });
}

export function useUpdateFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateFolderRequest }) =>
      folderService.update(id, input),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: folderKeys.all });
      void queryClient.invalidateQueries({ queryKey: folderKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useDeleteFolder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => folderService.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: folderKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}
