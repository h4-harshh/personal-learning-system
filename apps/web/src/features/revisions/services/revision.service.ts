import type {
  CompleteRevisionResult,
  CreateRevisionScheduleRequest,
  ListRevisionsQuery,
  PaginatedResponse,
  RescheduleRevisionRequest,
  Revision,
} from '@pls/shared-types';
import { apiClient } from '../../../lib/api';

export const revisionKeys = {
  all: ['revisions'] as const,
  lists: () => [...revisionKeys.all, 'list'] as const,
  list: (query: ListRevisionsQuery) => [...revisionKeys.lists(), query] as const,
};

export const revisionService = {
  async list(query: ListRevisionsQuery): Promise<PaginatedResponse<Revision>> {
    const res = await apiClient.listRevisions(query);
    return res.data;
  },

  async createSchedule(input: CreateRevisionScheduleRequest): Promise<Revision> {
    const res = await apiClient.createRevisionSchedule(input);
    return res.data;
  },

  async complete(id: string): Promise<CompleteRevisionResult> {
    const res = await apiClient.completeRevision(id);
    return res.data;
  },

  async cancel(id: string): Promise<Revision> {
    const res = await apiClient.cancelRevision(id);
    return res.data;
  },

  async reschedule(id: string, input: RescheduleRevisionRequest): Promise<Revision> {
    const res = await apiClient.rescheduleRevision(id, input);
    return res.data;
  },
};
