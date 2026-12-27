import type {
  CreateRoadmapNodeRequest,
  CreateRoadmapRequest,
  MoveRoadmapNodeRequest,
  Roadmap,
  RoadmapNode,
  RoadmapNodeTree,
  Task,
  UpdateRoadmapNodeRequest,
  UpdateRoadmapRequest,
} from '@pls/shared-types';
import { apiClient } from '../../../lib/api';

export const roadmapKeys = {
  all: ['roadmaps'] as const,
  list: () => [...roadmapKeys.all, 'list'] as const,
  detail: (id: string) => [...roadmapKeys.all, 'detail', id] as const,
  nodes: (roadmapId: string) => [...roadmapKeys.all, 'nodes', roadmapId] as const,
  nodeTasks: (nodeId: string) => [...roadmapKeys.all, 'nodeTasks', nodeId] as const,
};

export const roadmapService = {
  async list(): Promise<Roadmap[]> {
    const res = await apiClient.listRoadmaps();
    return res.data;
  },

  async getById(id: string): Promise<Roadmap> {
    const res = await apiClient.getRoadmap(id);
    return res.data;
  },

  async create(input: CreateRoadmapRequest): Promise<Roadmap> {
    const res = await apiClient.createRoadmap(input);
    return res.data;
  },

  async update(id: string, input: UpdateRoadmapRequest): Promise<Roadmap> {
    const res = await apiClient.updateRoadmap(id, input);
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.deleteRoadmap(id);
    return res.data;
  },

  async getNodesTree(roadmapId: string): Promise<RoadmapNodeTree[]> {
    const res = await apiClient.getRoadmapNodesTree(roadmapId);
    return res.data;
  },

  async createNode(roadmapId: string, input: CreateRoadmapNodeRequest): Promise<RoadmapNode> {
    const res = await apiClient.createRoadmapNode(roadmapId, input);
    return res.data;
  },

  async updateNode(nodeId: string, input: UpdateRoadmapNodeRequest): Promise<RoadmapNode> {
    const res = await apiClient.updateRoadmapNode(nodeId, input);
    return res.data;
  },

  async moveNode(nodeId: string, input: MoveRoadmapNodeRequest): Promise<RoadmapNode> {
    const res = await apiClient.moveRoadmapNode(nodeId, input);
    return res.data;
  },

  async deleteNode(nodeId: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.deleteRoadmapNode(nodeId);
    return res.data;
  },

  async listNodeTasks(nodeId: string): Promise<Task[]> {
    const res = await apiClient.listRoadmapNodeTasks(nodeId);
    return res.data;
  },

  async linkTask(taskId: string, nodeId: string): Promise<Task> {
    const res = await apiClient.linkTaskToRoadmapNode(taskId, nodeId);
    return res.data;
  },

  async unlinkTask(taskId: string, nodeId: string): Promise<Task> {
    const res = await apiClient.unlinkTaskFromRoadmapNode(taskId, nodeId);
    return res.data;
  },
};
