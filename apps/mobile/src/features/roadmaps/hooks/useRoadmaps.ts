import type {
  CreateRoadmapNodeRequest,
  CreateRoadmapRequest,
  MoveRoadmapNodeRequest,
  Roadmap,
  RoadmapNodeTree,
  UpdateRoadmapNodeRequest,
  UpdateRoadmapRequest,
} from '@pls/shared-types';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../../lib/api';
import {
  readThroughCacheEntity,
  readThroughCacheList,
} from '../../offline/hooks/offline-query-helpers';

export const roadmapKeys = {
  all: ['roadmaps'] as const,
  list: () => [...roadmapKeys.all, 'list'] as const,
  detail: (id: string) => [...roadmapKeys.all, 'detail', id] as const,
  nodes: (roadmapId: string) => [...roadmapKeys.all, 'nodes', roadmapId] as const,
  nodeTasks: (nodeId: string) => [...roadmapKeys.all, 'nodeTasks', nodeId] as const,
  taskNodes: (taskId: string) => ['tasks', 'roadmapNodes', taskId] as const,
};

function mapTreeNodes(
  nodes: RoadmapNodeTree[],
  nodeId: string,
  updater: (node: RoadmapNodeTree) => RoadmapNodeTree,
): RoadmapNodeTree[] {
  return nodes.map((n) => ({
    ...(n.id === nodeId ? updater(n) : n),
    children: mapTreeNodes(n.children, nodeId, updater),
  }));
}

export function useRoadmapsList() {
  return useQuery({
    queryKey: roadmapKeys.list(),
    queryFn: () =>
      readThroughCacheList<Roadmap>('roadmap', async () => (await apiClient.listRoadmaps()).data),
  });
}

export function useRoadmapDetail(id: string) {
  return useQuery({
    queryKey: roadmapKeys.detail(id),
    enabled: id.length > 0,
    queryFn: () =>
      readThroughCacheEntity<Roadmap>(
        'roadmap',
        id,
        async () => (await apiClient.getRoadmap(id)).data,
      ),
  });
}

export function useRoadmapNodesTree(roadmapId: string) {
  return useQuery({
    queryKey: roadmapKeys.nodes(roadmapId),
    enabled: roadmapId.length > 0,
    queryFn: () =>
      readThroughCacheList<RoadmapNodeTree>(
        'roadmap_node',
        async () => (await apiClient.getRoadmapNodesTree(roadmapId)).data,
        roadmapId,
      ),
  });
}

export function useRoadmapsNodeTrees(roadmapIds: string[]) {
  return useQueries({
    queries: roadmapIds.map((id) => ({
      queryKey: roadmapKeys.nodes(id),
      enabled: id.length > 0,
      queryFn: () =>
        readThroughCacheList<RoadmapNodeTree>(
          'roadmap_node',
          async () => (await apiClient.getRoadmapNodesTree(id)).data,
          id,
        ),
    })),
  });
}

export function useRoadmapNodeTasks(nodeId: string) {
  return useQuery({
    queryKey: roadmapKeys.nodeTasks(nodeId),
    enabled: nodeId.length > 0,
    queryFn: async () => (await apiClient.listRoadmapNodeTasks(nodeId)).data,
  });
}

export function useTaskRoadmapNodes(taskId: string) {
  return useQuery({
    queryKey: roadmapKeys.taskNodes(taskId),
    enabled: taskId.length > 0,
    queryFn: async () => (await apiClient.listTaskRoadmapNodes(taskId)).data,
  });
}

export function useCreateRoadmap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateRoadmapRequest) => (await apiClient.createRoadmap(input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
    },
  });
}

export function useUpdateRoadmap(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: UpdateRoadmapRequest) =>
      (await apiClient.updateRoadmap(id, input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
    },
  });
}

export function useDeleteRoadmap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => (await apiClient.deleteRoadmap(id)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
    },
  });
}

export function useCreateRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateRoadmapNodeRequest) =>
      (await apiClient.createRoadmapNode(roadmapId, input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
    },
  });
}

export function useUpdateRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      nodeId,
      input,
    }: {
      nodeId: string;
      input: UpdateRoadmapNodeRequest;
    }) => (await apiClient.updateRoadmapNode(nodeId, input)).data,
    onMutate: async ({ nodeId, input }) => {
      await queryClient.cancelQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
      const previousTree = queryClient.getQueryData<RoadmapNodeTree[]>(
        roadmapKeys.nodes(roadmapId),
      );
      if (previousTree) {
        queryClient.setQueryData<RoadmapNodeTree[]>(
          roadmapKeys.nodes(roadmapId),
          mapTreeNodes(previousTree, nodeId, (n) => ({
            ...n,
            ...input,
            description:
              input.description === null ? undefined : (input.description ?? n.description),
          })),
        );
      }
      return { previousTree };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousTree) {
        queryClient.setQueryData(roadmapKeys.nodes(roadmapId), context.previousTree);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
    },
  });
}

export function useMoveRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ nodeId, input }: { nodeId: string; input: MoveRoadmapNodeRequest }) =>
      (await apiClient.moveRoadmapNode(nodeId, input)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
    },
  });
}

export function useDeleteRoadmapNode(roadmapId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (nodeId: string) => (await apiClient.deleteRoadmapNode(nodeId)).data,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodes(roadmapId) });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
      void queryClient.invalidateQueries({ queryKey: ['notes'] });
    },
  });
}

export function useLinkTaskToNode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ taskId, nodeId }: { taskId: string; nodeId: string }) =>
      (await apiClient.linkTaskToRoadmapNode(taskId, nodeId)).data,
    onSuccess: (_data, { taskId, nodeId }) => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodeTasks(nodeId) });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.taskNodes(taskId) });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}

export function useUnlinkTaskFromNode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ taskId, nodeId }: { taskId: string; nodeId: string }) =>
      (await apiClient.unlinkTaskFromRoadmapNode(taskId, nodeId)).data,
    onSuccess: (_data, { taskId, nodeId }) => {
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.nodeTasks(nodeId) });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.taskNodes(taskId) });
      void queryClient.invalidateQueries({ queryKey: ['tasks'] });
    },
  });
}
