import type {
  CreateRoadmapNodeRequest,
  CreateRoadmapRequest,
  MoveRoadmapNodeRequest,
  UpdateRoadmapNodeRequest,
  UpdateRoadmapRequest,
} from '@pls/shared-types';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { taskKeys } from '../../tasks/services/task.service';
import { roadmapKeys, roadmapService } from '../services/roadmap.service';

export function useRoadmapsList() {
  return useQuery({
    queryKey: roadmapKeys.list(),
    queryFn: () => roadmapService.list(),
  });
}

export function useRoadmapDetail(id: string | undefined) {
  return useQuery({
    queryKey: roadmapKeys.detail(id ?? ''),
    queryFn: () => roadmapService.getById(id!),
    enabled: Boolean(id),
  });
}

export function useRoadmapNodesTree(roadmapId: string | undefined) {
  return useQuery({
    queryKey: roadmapKeys.nodes(roadmapId ?? ''),
    queryFn: () => roadmapService.getNodesTree(roadmapId!),
    enabled: Boolean(roadmapId),
  });
}

export function useRoadmapsNodeTrees(roadmapIds: string[]) {
  return useQueries({
    queries: roadmapIds.map((id) => ({
      queryKey: roadmapKeys.nodes(id),
      queryFn: () => roadmapService.getNodesTree(id),
    })),
  });
}

export function useRoadmapNodeTasks(nodeId: string | null) {
  return useQuery({
    queryKey: roadmapKeys.nodeTasks(nodeId ?? ''),
    queryFn: () => roadmapService.listNodeTasks(nodeId!),
    enabled: Boolean(nodeId),
  });
}

export function useCreateRoadmap() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRoadmapRequest) => roadmapService.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
    },
  });
}

export function useUpdateRoadmap() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateRoadmapRequest }) =>
      roadmapService.update(id, input),
    onSuccess: (_data, { id }) => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.detail(id) });
    },
  });
}

export function useDeleteRoadmap() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => roadmapService.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useCreateRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRoadmapNodeRequest) => roadmapService.createNode(roadmapId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
    },
  });
}

export function useUpdateRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ nodeId, input }: { nodeId: string; input: UpdateRoadmapNodeRequest }) =>
      roadmapService.updateNode(nodeId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
    },
  });
}

export function useMoveRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ nodeId, input }: { nodeId: string; input: MoveRoadmapNodeRequest }) =>
      roadmapService.moveNode(nodeId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
    },
  });
}

export function useDeleteRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (nodeId: string) => roadmapService.deleteNode(nodeId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useLinkTaskToNode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ taskId, nodeId }: { taskId: string; nodeId: string }) =>
      roadmapService.linkTask(taskId, nodeId),
    onSuccess: (_data, { nodeId }) => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodeTasks(nodeId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}

export function useUnlinkTaskFromNode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ taskId, nodeId }: { taskId: string; nodeId: string }) =>
      roadmapService.unlinkTask(taskId, nodeId),
    onSuccess: (_data, { nodeId }) => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodeTasks(nodeId) });
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
    },
  });
}
