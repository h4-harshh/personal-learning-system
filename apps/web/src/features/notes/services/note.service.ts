import type {
  CreateNoteRequest,
  ListNotesQuery,
  Note,
  PaginatedResponse,
  UpdateNoteRequest,
} from '@pls/shared-types';
import { apiClient } from '../../../lib/api';

export const noteKeys = {
  all: ['notes'] as const,
  lists: () => [...noteKeys.all, 'list'] as const,
  list: (query: ListNotesQuery) => [...noteKeys.lists(), query] as const,
  details: () => [...noteKeys.all, 'detail'] as const,
  detail: (id: string) => [...noteKeys.details(), id] as const,
};

export const noteService = {
  async list(query: ListNotesQuery): Promise<PaginatedResponse<Note>> {
    const res = await apiClient.listNotes(query);
    return res.data;
  },

  async getById(id: string): Promise<Note> {
    const res = await apiClient.getNote(id);
    return res.data;
  },

  async create(input: CreateNoteRequest): Promise<Note> {
    const res = await apiClient.createNote(input);
    return res.data;
  },

  async update(id: string, input: UpdateNoteRequest): Promise<Note> {
    const res = await apiClient.updateNote(id, input);
    return res.data;
  },

  async remove(id: string): Promise<{ deleted: boolean; id: string }> {
    const res = await apiClient.deleteNote(id);
    return res.data;
  },
};
