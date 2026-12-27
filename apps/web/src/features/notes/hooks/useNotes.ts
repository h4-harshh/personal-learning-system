import type { CreateNoteRequest, ListNotesQuery, UpdateNoteRequest } from '@pls/shared-types';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { noteKeys, noteService } from '../services/note.service';

export function useNotesList(query: ListNotesQuery) {
  return useQuery({
    queryKey: noteKeys.list(query),
    queryFn: () => noteService.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useNoteDetail(id: string | null) {
  return useQuery({
    queryKey: noteKeys.detail(id ?? ''),
    queryFn: () => noteService.getById(id!),
    enabled: Boolean(id),
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateNoteRequest) => noteService.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
    },
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateNoteRequest }) =>
      noteService.update(id, input),
    onSuccess: (updated, { id }) => {
      queryClient.setQueryData(noteKeys.detail(id), updated);
      void queryClient.invalidateQueries({ queryKey: noteKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: ['notes', 'recent'] });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => noteService.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: noteKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
    },
  });
}
