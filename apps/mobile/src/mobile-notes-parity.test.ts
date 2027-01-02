import type { Note } from '@pls/shared-types';
import { updateNoteSchema } from '@pls/shared-validation';
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-sqlite', () => ({
  openDatabaseAsync: vi.fn(),
}));

vi.mock('expo-network', () => ({
  getNetworkStateAsync: vi.fn(async () => ({ isConnected: true, isInternetReachable: true })),
  addNetworkStateListener: vi.fn(() => ({ remove: vi.fn() })),
}));

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import {
  countActiveNoteFilters,
  filterNotesClientSide,
  hasActiveNoteFilters,
  sortNotes,
  validateNoteAssociations,
} from './features/notes/utils/notes-helpers';
import { filterNotesOffline } from './features/offline/hooks/offline-query-helpers';

function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: 'note-1',
    userId: 'user-1',
    taskId: 'task-1',
    roadmapNodeId: null,
    folderIds: [],
    tagIds: [],
    title: 'Sample Note',
    content: 'Markdown body',
    createdAt: '2026-03-01T10:00:00.000Z',
    updatedAt: '2026-03-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('M5.10 mobile notes parity', () => {
  it('sorts notes by newest, oldest, A-Z, Z-A and handles missing or equal timestamps safely', () => {
    const n1 = makeNote({
      id: 'b-id',
      title: 'Beta Topic',
      updatedAt: '2026-03-02T10:00:00.000Z',
    });
    const n2 = makeNote({
      id: 'a-id',
      title: 'Alpha Topic',
      updatedAt: '2026-03-02T10:00:00.000Z',
    });
    const n3 = makeNote({
      id: 'c-id',
      title: 'Gamma Topic',
      updatedAt: '2026-03-05T10:00:00.000Z',
    });
    const n4 = makeNote({
      id: 'd-id',
      title: 'Delta Topic',
      updatedAt: '',
    });

    const newest = sortNotes([n1, n2, n3, n4], 'newest');
    expect(newest.map((n) => n.id)).toEqual(['c-id', 'a-id', 'b-id', 'd-id']);

    const oldest = sortNotes([n1, n2, n3, n4], 'oldest');
    expect(oldest.map((n) => n.id)).toEqual(['d-id', 'a-id', 'b-id', 'c-id']);

    const az = sortNotes([n1, n2, n3, n4], 'az');
    expect(az.map((n) => n.title)).toEqual([
      'Alpha Topic',
      'Beta Topic',
      'Delta Topic',
      'Gamma Topic',
    ]);

    const za = sortNotes([n1, n2, n3, n4], 'za');
    expect(za.map((n) => n.title)).toEqual([
      'Gamma Topic',
      'Delta Topic',
      'Beta Topic',
      'Alpha Topic',
    ]);
  });

  it('filters notes by folder, tag, task, roadmapNodeId, combined filters, and search', () => {
    const notes: Note[] = [
      makeNote({
        id: 'n1',
        title: 'React Hooks',
        content: 'useEffect notes',
        folderIds: ['f1'],
        tagIds: ['t1'],
        taskId: 'task-1',
        roadmapNodeId: 'node-1',
      }),
      makeNote({
        id: 'n2',
        title: 'SQLite Caching',
        content: 'Offline queue',
        folderIds: ['f1', 'f2'],
        tagIds: ['t2'],
        taskId: 'task-2',
        roadmapNodeId: null,
      }),
      makeNote({
        id: 'n3',
        title: 'React Router',
        content: 'Navigation',
        folderIds: ['f2'],
        tagIds: ['t1'],
        taskId: null,
        roadmapNodeId: 'node-1',
      }),
    ];

    expect(filterNotesClientSide(notes, { folderId: 'f1' }).map((n) => n.id)).toEqual(['n1', 'n2']);
    expect(filterNotesClientSide(notes, { tagId: 't1' }).map((n) => n.id)).toEqual(['n1', 'n3']);
    expect(filterNotesClientSide(notes, { taskId: 'task-2' }).map((n) => n.id)).toEqual(['n2']);
    expect(filterNotesClientSide(notes, { roadmapNodeId: 'node-1' }).map((n) => n.id)).toEqual([
      'n1',
      'n3',
    ]);
    expect(
      filterNotesClientSide(notes, { folderId: 'f2', tagId: 't1' }, 'router').map((n) => n.id),
    ).toEqual(['n3']);
  });

  it('tracks active filter counts and reset state accurately', () => {
    expect(countActiveNoteFilters({})).toBe(0);
    expect(hasActiveNoteFilters({})).toBe(false);
    expect(countActiveNoteFilters({ folderId: 'f1', tagId: 't1' })).toBe(2);
    expect(hasActiveNoteFilters({ taskId: 'task-1' })).toBe(true);
  });

  it('validates note associations and preserves partial update payloads', () => {
    expect(validateNoteAssociations({ taskId: null, roadmapNodeId: null })).not.toBeNull();
    expect(validateNoteAssociations({ taskId: 'task-1', roadmapNodeId: null })).toBeNull();
    expect(validateNoteAssociations({ taskId: null, roadmapNodeId: 'node-1' })).toBeNull();

    const parsed = updateNoteSchema.safeParse({
      folderIds: ['f1'],
      tagIds: ['t1', 't2'],
      taskId: null,
      roadmapNodeId: 'node-1',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.title).toBeUndefined();
      expect(parsed.data.content).toBeUndefined();
    }
  });

  it('filters cached notes offline by all dimensions and paginates deterministically', () => {
    const cached: Note[] = [
      makeNote({
        id: '1',
        title: 'Note One',
        folderIds: ['f1'],
        tagIds: ['t1'],
        updatedAt: '2026-03-01T10:00:00.000Z',
      }),
      makeNote({
        id: '2',
        title: 'Note Two',
        folderIds: ['f1'],
        tagIds: ['t1'],
        updatedAt: '2026-03-03T10:00:00.000Z',
      }),
      makeNote({
        id: '3',
        title: 'Note Three',
        folderIds: ['f2'],
        tagIds: ['t2'],
        updatedAt: '2026-03-04T10:00:00.000Z',
      }),
    ];

    const page1 = filterNotesOffline(cached, {
      page: 1,
      limit: 1,
      folderId: 'f1',
      tagId: 't1',
    });
    expect(page1.meta.total).toBe(2);
    expect(page1.meta.totalPages).toBe(2);
    expect(page1.items[0]?.id).toBe('2');

    const page2 = filterNotesOffline(cached, {
      page: 2,
      limit: 1,
      folderId: 'f1',
      tagId: 't1',
    });
    expect(page2.items[0]?.id).toBe('1');
  });
});
