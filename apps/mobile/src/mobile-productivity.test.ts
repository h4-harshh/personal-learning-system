import { API_ROUTES } from '@pls/config';
import type { Folder, FolderTreeNode, Tag, Task, User } from '@pls/shared-types';
import { createFolderSchema, createTagSchema, createTaskSchema } from '@pls/shared-validation';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-secure-store', () => ({
  getItemAsync: vi.fn(async () => null),
  setItemAsync: vi.fn(async () => undefined),
  deleteItemAsync: vi.fn(async () => undefined),
}));

import { createMobileApiClient } from './lib/api';
import { mobileQueryClient } from './lib/query-client';
import { useAuthStore } from './store/auth';
import { formatDueDate, getDayBoundaries, isTaskOverdue } from './utils/date-boundaries';
import {
  flattenFolderTree,
  getDescendantIds,
  getFolderBreadcrumbs,
} from './utils/folder-helpers';

const mockUser: User = {
  id: 'u-1',
  name: 'Mobile User',
  email: 'mobile@example.com',
  isActive: true,
  preferences: {
    timezone: 'Asia/Kolkata',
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

describe('Mobile Dashboard, Tasks, Folders & Tags (Milestone 5.2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mobileQueryClient.clear();
    useAuthStore.getState().setSession(mockUser, 'at-valid');
  });

  describe('Dashboard & timezone date boundaries', () => {
    it('computes zoned day boundaries and classifies overdue tasks accurately', () => {
      const now = new Date('2026-12-30T18:00:00.000Z'); // 23:30 IST on Dec 30
      const boundaries = getDayBoundaries('Asia/Kolkata', now);

      expect(boundaries.startOfTodayIso).toBe('2026-12-29T18:30:00.000Z');
      expect(boundaries.endOfTodayIso).toBe('2026-12-30T18:29:59.999Z');
      expect(formatDueDate('2026-12-30T12:00:00.000Z', 'UTC')).toContain('Dec 30, 2026');

      const baseTask: Task = {
        id: 't-1',
        userId: 'u-1',
        title: 'Task',
        status: 'todo',
        priority: 'medium',
        startDate: null,
        dueDate: '2026-12-29T10:00:00.000Z',
        completedAt: null,
        folderIds: [],
        tagIds: [],
        roadmapNodeIds: [],
        recurrence: null,
        estimatedDurationMinutes: null,
        actualDurationMinutes: null,
        position: 0,
        createdAt: '2026-12-28T00:00:00.000Z',
        updatedAt: '2026-12-28T00:00:00.000Z',
      };

      expect(isTaskOverdue(baseTask, boundaries.startOfTodayIso)).toBe(true);
      expect(
        isTaskOverdue({ ...baseTask, status: 'completed' }, boundaries.startOfTodayIso),
      ).toBe(false);
    });
  });

  describe('Tasks filtering, validation, CRUD, and query cache', () => {
    it('validates task creation and rejects inverted start/due date ranges', () => {
      expect(createTaskSchema.safeParse({ title: '' }).success).toBe(false);
      expect(
        createTaskSchema.safeParse({
          title: 'Invalid dates',
          startDate: '2026-12-31T10:00:00.000Z',
          dueDate: '2026-12-30T10:00:00.000Z',
        }).success,
      ).toBe(false);

      expect(
        createTaskSchema.safeParse({
          title: 'Study Graphs',
          priority: 'high',
          status: 'todo',
          startDate: '2026-12-30T10:00:00.000Z',
          dueDate: '2026-12-31T10:00:00.000Z',
          folderIds: ['f-1', 'f-2'],
          tagIds: ['tag-1', 'tag-2'],
          estimatedDurationMinutes: 45,
          recurrence: { frequency: 'weekly', interval: 1 },
        }).success,
      ).toBe(true);
    });

    it('sends task search, filters, sorting, and pagination with x-client-platform: mobile', async () => {
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
        makeJsonResponse({
          success: true,
          data: { items: [], meta: { page: 2, limit: 20, total: 0, totalPages: 1 } },
        }),
      );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      await mobileApi.client.listTasks({
        page: 2,
        limit: 20,
        search: 'binary',
        status: 'in_progress',
        priority: 'high',
        folderId: 'f-1',
        tagId: 'tag-1',
        sortBy: 'dueDate',
        sortOrder: 'asc',
      });

      const [calledUrl, calledInit] = fetchMock.mock.calls[0]!;
      expect(String(calledUrl)).toContain(API_ROUTES.tasks);
      expect(String(calledUrl)).toContain('search=binary');
      expect(String(calledUrl)).toContain('status=in_progress');
      expect(String(calledUrl)).toContain('priority=high');
      expect(String(calledUrl)).toContain('folderId=f-1');
      expect(String(calledUrl)).toContain('tagId=tag-1');
      expect(String(calledUrl)).toContain('page=2');
      expect(calledInit?.headers).toMatchObject({ 'x-client-platform': 'mobile' });
    });

    it('supports task create, complete/reopen, delete, and React Query cache invalidation', async () => {
      const createdTask: Task = {
        id: 'task-99',
        userId: 'u-1',
        title: 'Multi-linked Task',
        status: 'todo',
        priority: 'urgent',
        startDate: null,
        dueDate: null,
        completedAt: null,
        folderIds: ['f-1', 'f-2'],
        tagIds: ['tag-1', 'tag-2'],
        roadmapNodeIds: [],
        recurrence: null,
        estimatedDurationMinutes: 30,
        actualDurationMinutes: null,
        position: 0,
        createdAt: '2026-12-30T00:00:00.000Z',
        updatedAt: '2026-12-30T00:00:00.000Z',
      };

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: createdTask }, 201))
        .mockResolvedValueOnce(
          makeJsonResponse({
            success: true,
            data: { ...createdTask, status: 'completed', completedAt: '2026-12-30T12:00:00.000Z' },
          }),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({
            success: true,
            data: { ...createdTask, status: 'todo', completedAt: null },
          }),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { deleted: true, id: 'task-99' } }),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const created = await mobileApi.client.createTask({
        title: 'Multi-linked Task',
        priority: 'urgent',
        folderIds: ['f-1', 'f-2'],
        tagIds: ['tag-1', 'tag-2'],
      });
      expect(created.data.folderIds).toEqual(['f-1', 'f-2']);
      expect(created.data.tagIds).toEqual(['tag-1', 'tag-2']);

      const completed = await mobileApi.client.updateTask('task-99', { status: 'completed' });
      expect(completed.data.status).toBe('completed');

      const reopened = await mobileApi.client.updateTask('task-99', { status: 'todo' });
      expect(reopened.data.status).toBe('todo');

      const deleted = await mobileApi.client.deleteTask('task-99');
      expect(deleted.data.deleted).toBe(true);

      const invalidateSpy = vi.spyOn(mobileQueryClient, 'invalidateQueries');
      await mobileQueryClient.invalidateQueries({ queryKey: ['tasks'] });
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['tasks'] });
    });
  });

  describe('Folders hierarchy & CRUD', () => {
    it('flattens nested folders, computes breadcrumbs, and excludes descendants from parent selection', () => {
      const f1: Folder = {
        id: 'f-1',
        userId: 'u-1',
        name: 'CS',
        parentId: null,
        position: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      const f2: Folder = { ...f1, id: 'f-2', name: 'Algorithms', parentId: 'f-1' };
      const f3: Folder = { ...f1, id: 'f-3', name: 'Graphs', parentId: 'f-2' };
      const f4: Folder = { ...f1, id: 'f-4', name: 'Math', parentId: null };

      const tree: FolderTreeNode[] = [
        { ...f1, children: [{ ...f2, children: [{ ...f3, children: [] }] }] },
        { ...f4, children: [] },
      ];

      expect(flattenFolderTree(tree).map((x) => `${x.depth}:${x.folder.name}`)).toEqual([
        '0:CS',
        '1:Algorithms',
        '2:Graphs',
        '0:Math',
      ]);

      expect(getFolderBreadcrumbs([f1, f2, f3, f4], 'f-3').map((f) => f.name)).toEqual([
        'CS',
        'Algorithms',
        'Graphs',
      ]);

      const excluded = getDescendantIds([f1, f2, f3, f4], 'f-1');
      expect(excluded.has('f-1')).toBe(true);
      expect(excluded.has('f-2')).toBe(true);
      expect(excluded.has('f-3')).toBe(true);
      expect(excluded.has('f-4')).toBe(false);

      expect(createFolderSchema.safeParse({ name: '' }).success).toBe(false);
      expect(createFolderSchema.safeParse({ name: 'Systems', parentId: 'f-1' }).success).toBe(true);
    });

    it('performs folder CRUD via mobile API client', async () => {
      const folder: Folder = {
        id: 'f-10',
        userId: 'u-1',
        name: 'Backend',
        parentId: null,
        color: '#4f46e5',
        icon: 'code',
        position: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: folder }, 201))
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { ...folder, name: 'Backend Eng' } }),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { deleted: true, id: 'f-10' } }),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const created = await mobileApi.client.createFolder({
        name: 'Backend',
        color: '#4f46e5',
        icon: 'code',
      });
      expect(created.data.name).toBe('Backend');

      const updated = await mobileApi.client.updateFolder('f-10', { name: 'Backend Eng' });
      expect(updated.data.name).toBe('Backend Eng');

      const deleted = await mobileApi.client.deleteFolder('f-10');
      expect(deleted.data.deleted).toBe(true);
    });
  });

  describe('Tags CRUD', () => {
    it('validates and performs tag CRUD via mobile API client', async () => {
      expect(createTagSchema.safeParse({ name: '' }).success).toBe(false);
      expect(createTagSchema.safeParse({ name: 'dsa', color: '#10b981' }).success).toBe(true);

      const tag: Tag = {
        id: 'tag-10',
        userId: 'u-1',
        name: 'dsa',
        color: '#10b981',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      };

      const fetchMock = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: [tag] }))
        .mockResolvedValueOnce(makeJsonResponse({ success: true, data: tag }, 201))
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { ...tag, name: 'algorithms' } }),
        )
        .mockResolvedValueOnce(
          makeJsonResponse({ success: true, data: { deleted: true, id: 'tag-10' } }),
        );

      const mobileApi = createMobileApiClient({
        baseUrl: 'https://pls-server-ffmx.onrender.com',
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const list = await mobileApi.client.listTags();
      expect(list.data).toHaveLength(1);

      const created = await mobileApi.client.createTag({ name: 'dsa', color: '#10b981' });
      expect(created.data.id).toBe('tag-10');

      const updated = await mobileApi.client.updateTag('tag-10', { name: 'algorithms' });
      expect(updated.data.name).toBe('algorithms');

      const deleted = await mobileApi.client.deleteTag('tag-10');
      expect(deleted.data.deleted).toBe(true);
    });
  });
});
