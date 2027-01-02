import type { Note } from '@pls/shared-types';

export type NoteSortOption = 'newest' | 'oldest' | 'az' | 'za';

export const NOTE_SORT_OPTIONS: Array<{ value: NoteSortOption; label: string }> = [
  { value: 'newest', label: 'Recently Updated' },
  { value: 'oldest', label: 'Oldest Updated' },
  { value: 'az', label: 'Alphabetical (A-Z)' },
  { value: 'za', label: 'Alphabetical (Z-A)' },
];

export interface NoteFilterState {
  folderId?: string;
  tagId?: string;
  taskId?: string;
  roadmapNodeId?: string;
}

function parseTimestampMs(iso: string | undefined | null): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Sorts notes deterministically with safe handling for missing or equal timestamps.
 */
export function sortNotes(notes: Note[], sortBy: NoteSortOption): Note[] {
  const copy = [...notes];
  copy.sort((a, b) => {
    const aMs = parseTimestampMs(a.updatedAt);
    const bMs = parseTimestampMs(b.updatedAt);

    if (sortBy === 'newest') {
      if (bMs !== aMs) return bMs - aMs;
      return a.id.localeCompare(b.id);
    }

    if (sortBy === 'oldest') {
      if (aMs !== bMs) return aMs - bMs;
      return a.id.localeCompare(b.id);
    }

    const titleCompare = a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
    if (sortBy === 'az') {
      if (titleCompare !== 0) return titleCompare;
      if (bMs !== aMs) return bMs - aMs;
      return a.id.localeCompare(b.id);
    }

    // 'za'
    if (titleCompare !== 0) return -titleCompare;
    if (bMs !== aMs) return bMs - aMs;
    return a.id.localeCompare(b.id);
  });
  return copy;
}

/**
 * Filters notes by folder, tag, task, roadmap topic, and optional search text.
 */
export function filterNotesClientSide(
  notes: Note[],
  filters: NoteFilterState,
  search?: string,
): Note[] {
  const searchLower = search?.trim().toLowerCase() ?? '';
  return notes.filter((n) => {
    if (filters.folderId && !n.folderIds.includes(filters.folderId)) return false;
    if (filters.tagId && !n.tagIds.includes(filters.tagId)) return false;
    if (filters.taskId && n.taskId !== filters.taskId) return false;
    if (filters.roadmapNodeId && n.roadmapNodeId !== filters.roadmapNodeId) return false;
    if (searchLower) {
      const inTitle = n.title.toLowerCase().includes(searchLower);
      const inContent = n.content.toLowerCase().includes(searchLower);
      if (!inTitle && !inContent) return false;
    }
    return true;
  });
}

export function countActiveNoteFilters(filters: NoteFilterState): number {
  let count = 0;
  if (filters.folderId) count += 1;
  if (filters.tagId) count += 1;
  if (filters.taskId) count += 1;
  if (filters.roadmapNodeId) count += 1;
  return count;
}

export function hasActiveNoteFilters(filters: NoteFilterState): boolean {
  return countActiveNoteFilters(filters) > 0;
}

/**
 * Backend requires every note to remain linked to at least a task or a roadmap topic.
 */
export function validateNoteAssociations(input: {
  taskId: string | null;
  roadmapNodeId: string | null;
}): string | null {
  if (!input.taskId && !input.roadmapNodeId) {
    return 'A note must stay linked to at least a task or a roadmap topic.';
  }
  return null;
}
