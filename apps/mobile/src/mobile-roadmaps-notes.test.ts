import { API_ROUTES } from '@pls/config';
import type { Note, Roadmap, RoadmapNodeTree, Task, User } from '@pls/shared-types';
import {
  createNoteSchema,
  createRoadmapNodeSchema,
  createRoadmapSchema,
  updateNoteSchema,
} from '@pls/shared-validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import { createMobileApiClient } from './lib/api';
import { mobileQueryClient } from './lib/query-client';
import { useAuthStore } from './store/auth';
import { parseInlineMarkdown, parseMarkdownBlocks } from './utils/markdown';
import {
  calculateNodeSubtreeProgress,
  calculateRoadmapProgress,
  findSiblings,
  flattenRoadmapTree,
  getDescendantNodeIds,
  getNodeAncestors,
} from './utils/roadmap-helpers';

const mockUser: User = {
  id: 'u-1',
  name: 'Mobile User',
  email: 'mobile@example.com',
  isActive: true,
  preferences: {
    timezone: 'UTC',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 28, 90],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('Mobile Roadmaps & Notes (Milestone 5.3)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mobileQueryClient.clear();
    useAuthStore.getState().setSession(mockUser, 'at-valid');
  });

  describe('Roadmaps CRUD & Progress', () => {
    it('validates and performs roadmap CRUD via mobile API client', async () => {
      expect(createRoadmapSchema.safeParse({ title: '' }).success).toBe(false);
      expect(createRoadmapSchema.safeParse({ title: 'Backend' }).success).toBe(true);

      const roadmap: Roadmap = {
        id: 'rm-1',
        userId: 'u-1',
        title: 'Backend',
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: [roadmap] }))
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: roadmap }, 201))
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { ...roadmap, title: 'Backend Pro' } }),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { deleted: true, id: 'rm-1' } }),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      expect((await mobileApi.client.listRoadmaps()).data).toHaveLength(1);
      expect((await mobileApi.client.createRoadmap({ title: 'Backend' })).data.id).toBe('rm-1');
      expect(
        (await mobileApi.client.updateRoadmap('rm-1', { title: 'Backend Pro' })).data.title,
      ).toBe('Backend Pro');
      expect((await mobileApi.client.deleteRoadmap('rm-1')).data.deleted).toBe(true);
    });

    it('calculates roadmap & subtree progress and resolves hierarchy/descendants/siblings', () => {
      const sub: RoadmapNodeTree = {
        id: 'n-3',
        userId: 'u-1',
        roadmapId: 'rm-1',
        title: 'HTTP/2',
        parentId: 'n-2',
        type: 'subtopic',
        status: 'completed',
        position: 0,
        estimatedDurationMinutes: 20,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
        children: [],
      };
      const topic: RoadmapNodeTree = {
        ...sub,
        id: 'n-2',
        title: 'HTTP',
        parentId: 'n-1',
        type: 'topic',
        status: 'not_started',
        children: [sub],
      };
      const section: RoadmapNodeTree = {
        ...sub,
        id: 'n-1',
        title: 'Networking',
        parentId: null,
        type: 'section',
        status: 'not_started',
        children: [topic],
      };

      expect(calculateRoadmapProgress([section])).toEqual({
        completed: 1,
        total: 3,
        percentage: 33,
      });
      expect(calculateNodeSubtreeProgress(section)).toEqual({
        completed: 1,
        total: 2,
        percentage: 50,
      });
      expect(flattenRoadmapTree([section]).map((x) => `${x.depth}:${x.node.id}`)).toEqual([
        '0:n-1',
        '1:n-2',
        '2:n-3',
      ]);
      expect(getDescendantNodeIds([section], 'n-1')).toEqual(new Set(['n-1', 'n-2', 'n-3']));
      expect(getNodeAncestors([section], 'n-3').map((n) => n.id)).toEqual(['n-1', 'n-2', 'n-3']);
      expect(findSiblings([section], 'n-1').map((n) => n.id)).toEqual(['n-2']);
      expect(createRoadmapNodeSchema.safeParse({ title: 'Caching', type: 'topic' }).success).toBe(
        true,
      );
    });

    it('links and unlinks tasks on roadmap nodes', async () => {
      const task: Task = {
        id: 't-1',
        userId: 'u-1',
        title: 'Read RFC 9110',
        status: 'todo',
        priority: 'high',
        startDate: null,
        dueDate: null,
        completedAt: null,
        folderIds: [],
        tagIds: [],
        roadmapNodeIds: ['n-2'],
        recurrence: null,
        estimatedDurationMinutes: null,
        actualDurationMinutes: null,
        position: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: task }))
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: [task] }))
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { ...task, roadmapNodeIds: [] } }),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const linked = await mobileApi.client.linkTaskToRoadmapNode('t-1', 'n-2');
      expect(linked.data.roadmapNodeIds).toEqual(['n-2']);

      const list = await mobileApi.client.listRoadmapNodeTasks('n-2');
      expect(list.data).toHaveLength(1);

      const unlinked = await mobileApi.client.unlinkTaskFromRoadmapNode('t-1', 'n-2');
      expect(unlinked.data.roadmapNodeIds).toEqual([]);
    });
  });

  describe('Notes CRUD, search & Markdown parser', () => {
    it('enforces task or topic link on note creation and supports search, update, and delete', async () => {
      expect(createNoteSchema.safeParse({ title: 'Orphan', content: 'hi' }).success).toBe(false);
      expect(
        createNoteSchema.safeParse({
          title: 'Linked',
          content: 'hi',
          roadmapNodeId: 'n-2',
        }).success,
      ).toBe(true);
      expect(updateNoteSchema.safeParse({ title: 'Updated', content: '# Hi' }).success).toBe(true);

      const note: Note = {
        id: 'note-1',
        userId: 'u-1',
        title: 'HTTP Notes',
        content: '# HTTP',
        taskId: null,
        roadmapNodeId: 'n-2',
        folderIds: [],
        tagIds: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(
          makeJsonResponse({
            success: true,
            data: { items: [note], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
          }),
        )
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: note }, 201))
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { ...note, content: '## Updated' } }),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { deleted: true, id: 'note-1' } }),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const listRes = await mobileApi.client.listNotes({ search: 'HTTP', roadmapNodeId: 'n-2' });
      expect(String(fetchMock.mock.calls[0]![0])).toContain(`${API_ROUTES.notes}?`);
      expect(listRes.data.items).toHaveLength(1);

      await mobileApi.client.createNote({
        title: 'HTTP Notes',
        content: '# HTTP',
        roadmapNodeId: 'n-2',
      });
      const updated = await mobileApi.client.updateNote('note-1', { content: '## Updated' });
      expect(updated.data.content).toBe('## Updated');

      const deleted = await mobileApi.client.deleteNote('note-1');
      expect(deleted.data.deleted).toBe(true);
    });

    it('parses headings, lists, checklists, code blocks, inline styles, and links', () => {
      const md = [
        '# Heading 1',
        '- Bullet item with **bold** and *italic*',
        '1. Numbered `code` item',
        '- [x] Completed check with [Docs](https://example.com)',
        '```ts',
        'const x = 1;',
        '```',
      ].join('\n');

      const blocks = parseMarkdownBlocks(md);
      expect(blocks).toEqual([
        { type: 'heading', level: 1, text: 'Heading 1' },
        { type: 'bullet', text: 'Bullet item with **bold** and *italic*' },
        { type: 'numbered', index: 1, text: 'Numbered `code` item' },
        { type: 'checklist', checked: true, text: 'Completed check with [Docs](https://example.com)' },
        { type: 'code', language: 'ts', code: 'const x = 1;' },
      ]);

      expect(parseInlineMarkdown('**bold** and `code` and [Docs](https://example.com)')).toEqual([
        { type: 'bold', text: 'bold' },
        { type: 'text', text: ' and ' },
        { type: 'code', text: 'code' },
        { type: 'text', text: ' and ' },
        { type: 'link', label: 'Docs', url: 'https://example.com' },
      ]);
    });
  });
});
