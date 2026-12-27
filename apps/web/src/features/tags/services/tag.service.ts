import type { CreateTagRequest, Tag, UpdateTagRequest } from '@pls/shared-types';
import { apiClient } from '../../../lib/api';
import { taskKeys } from '../../tasks/services/task.service';

export const tagKeys = {
  all: taskKeys.tags,
  list: () => [...taskKeys.tags, 'list'] as const,
};

export const tagService = {
  async list(): Promise<Tag[]> {
    const res = await apiClient.listTags();
    return res.data;
  },

  async create(input: CreateTagRequest): Promise<Tag> {
    const res = await apiClient.createTag(input);
    return res.data;
  },

  async update(id: string, input: UpdateTagRequest): Promise<Tag> {
    const res = await apiClient.updateTag(id, input);
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.deleteTag(id);
    return res.data;
  },
};
