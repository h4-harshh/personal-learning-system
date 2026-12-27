import type {
  CreateTaskRequest,
  Folder,
  ListTasksQuery,
  PaginatedResponse,
  Tag,
  Task,
  UpdateTaskRequest,
} from '@pls/shared-types';
import { apiClient } from '../../../lib/api';

export const taskKeys = {
  all: ['tasks'] as const,
  lists: () => [...taskKeys.all, 'list'] as const,
  list: (query: ListTasksQuery) => [...taskKeys.lists(), query] as const,
  details: () => [...taskKeys.all, 'detail'] as const,
  detail: (id: string) => [...taskKeys.details(), id] as const,
  folders: ['folders'] as const,
  tags: ['tags'] as const,
};

export const taskService = {
  async list(query: ListTasksQuery): Promise<PaginatedResponse<Task>> {
    const res = await apiClient.listTasks(query);
    return res.data;
  },

  async getById(id: string): Promise<Task> {
    const res = await apiClient.getTask(id);
    return res.data;
  },

  async create(input: CreateTaskRequest): Promise<Task> {
    const res = await apiClient.createTask(input);
    return res.data;
  },

  async update(id: string, input: UpdateTaskRequest): Promise<Task> {
    const res = await apiClient.updateTask(id, input);
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.deleteTask(id);
    return res.data;
  },

  async listFolders(): Promise<Folder[]> {
    const res = await apiClient.listFolders();
    return res.data;
  },

  async listTags(): Promise<Tag[]> {
    const res = await apiClient.listTags();
    return res.data;
  },
};
