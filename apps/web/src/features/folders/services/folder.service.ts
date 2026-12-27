import type {
  CreateFolderRequest,
  Folder,
  FolderTreeNode,
  UpdateFolderRequest,
} from '@pls/shared-types';
import { apiClient } from '../../../lib/api';
import { taskKeys } from '../../tasks/services/task.service';

export const folderKeys = {
  all: taskKeys.folders,
  list: () => [...taskKeys.folders, 'list'] as const,
  tree: () => [...taskKeys.folders, 'tree'] as const,
  detail: (id: string) => [...taskKeys.folders, 'detail', id] as const,
};

export const folderService = {
  async list(): Promise<Folder[]> {
    const res = await apiClient.listFolders();
    return res.data;
  },

  async listTree(): Promise<FolderTreeNode[]> {
    const res = await apiClient.listFolderTree();
    return res.data;
  },

  async getById(id: string): Promise<Folder> {
    const res = await apiClient.getFolder(id);
    return res.data;
  },

  async create(input: CreateFolderRequest): Promise<Folder> {
    const res = await apiClient.createFolder(input);
    return res.data;
  },

  async update(id: string, input: UpdateFolderRequest): Promise<Folder> {
    const res = await apiClient.updateFolder(id, input);
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.deleteFolder(id);
    return res.data;
  },
};
