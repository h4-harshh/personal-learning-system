import { ApiClientError } from '@pls/api-client';
import type { Folder, Tag, Task, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FolderFormDialog } from './features/folders/components/FolderFormDialog';
import { getDescendantIds } from './features/folders/utils/folder-helpers';
import { apiClient } from './lib/api';
import { FolderTasksPage } from './pages/FolderTasksPage';
import { FoldersPage } from './pages/FoldersPage';
import { TagTasksPage } from './pages/TagTasksPage';
import { TagsPage } from './pages/TagsPage';
import { TasksPage } from './pages/TasksPage';
import { useAuthStore } from './store/auth';

const mockUser: User = {
  id: 'user-1',
  name: 'Alex Learner',
  email: 'alex@example.com',
  isActive: true,
  preferences: {
    timezone: 'UTC',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 15, 30],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const rootFolder: Folder = {
  id: 'folder-root',
  userId: 'user-1',
  name: 'Computer Science',
  description: 'Core CS subjects',
  parentId: null,
  color: '#4f46e5',
  icon: 'book',
  position: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const childFolder: Folder = {
  id: 'folder-child',
  userId: 'user-1',
  name: 'Algorithms',
  parentId: 'folder-root',
  color: '#10b981',
  icon: 'code',
  position: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tagA: Tag = {
  id: 'tag-1',
  userId: 'user-1',
  name: 'dsa',
  color: '#0ea5e9',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tagB: Tag = {
  id: 'tag-2',
  userId: 'user-1',
  name: 'interview',
  color: '#f59e0b',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    userId: 'user-1',
    title: 'Solve Graph BFS',
    status: 'todo',
    priority: 'high',
    startDate: null,
    dueDate: null,
    completedAt: null,
    folderIds: ['folder-root', 'folder-child'],
    tagIds: ['tag-1', 'tag-2'],
    roadmapNodeIds: ['node-1'],
    recurrence: null,
    estimatedDurationMinutes: null,
    actualDurationMinutes: null,
    position: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function renderWithQuery(ui: React.ReactNode, initialRoute = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Folder & Tag Management UI (Milestone 4.4)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().setSession(mockUser, 'access-token');
  });

  describe('FoldersPage & Hierarchy', () => {
    it('renders nested folders, supports expand/collapse, empty and error states', async () => {
      vi.spyOn(apiClient, 'listFolders')
        .mockRejectedValueOnce(
          new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Folder load error' }),
        )
        .mockResolvedValueOnce({ success: true, data: [] })
        .mockResolvedValue({ success: true, data: [rootFolder, childFolder] });

      renderWithQuery(<FoldersPage />);

      expect(await screen.findByText('Folder load error')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('No folders yet')).toBeInTheDocument();

      // Re-render with nested folders
      cleanup();
      renderWithQuery(<FoldersPage />);
      expect(await screen.findByText('Computer Science')).toBeInTheDocument();
      expect(screen.getByText('Algorithms')).toBeInTheDocument();

      // Collapse root folder -> child disappears
      fireEvent.click(screen.getByRole('button', { name: 'Collapse Computer Science' }));
      expect(screen.queryByText('Algorithms')).not.toBeInTheDocument();

      // Expand root folder -> child reappears
      fireEvent.click(screen.getByRole('button', { name: 'Expand Computer Science' }));
      expect(screen.getByText('Algorithms')).toBeInTheDocument();
    });

    it('creates, edits, deletes folders and prevents self/descendant parent selection', async () => {
      expect(Array.from(getDescendantIds([rootFolder, childFolder], 'folder-root'))).toEqual([
        'folder-root',
        'folder-child',
      ]);

      vi.spyOn(apiClient, 'listFolders').mockResolvedValue({
        success: true,
        data: [rootFolder, childFolder],
      });
      const createSpy = vi
        .spyOn(apiClient, 'createFolder')
        .mockResolvedValue({ success: true, data: rootFolder });
      const updateSpy = vi
        .spyOn(apiClient, 'updateFolder')
        .mockResolvedValue({ success: true, data: { ...childFolder, name: 'Graphs' } });
      const deleteSpy = vi
        .spyOn(apiClient, 'deleteFolder')
        .mockResolvedValue({ success: true, data: { deleted: true, id: 'folder-child' } });

      renderWithQuery(<FoldersPage />);
      await screen.findByText('Computer Science');

      // Create folder
      fireEvent.click(screen.getByRole('button', { name: 'Create Folder' }));
      fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Databases' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create folder' }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));

      // Edit child folder
      fireEvent.click(screen.getByRole('button', { name: 'Edit Algorithms' }));
      fireEvent.change(screen.getByLabelText('Folder name'), { target: { value: 'Graphs' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(updateSpy).toHaveBeenCalledWith(
          'folder-child',
          expect.objectContaining({ name: 'Graphs' }),
        ),
      );

      // Delete child folder
      fireEvent.click(screen.getByRole('button', { name: 'Delete Algorithms' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('folder-child'));

      // FolderFormDialog excludes self and descendants when editing rootFolder
      renderWithQuery(
        <FolderFormDialog
          open
          onClose={() => undefined}
          folder={rootFolder}
          allFolders={[rootFolder, childFolder]}
        />,
      );
      const parentSelect = screen.getAllByLabelText('Parent folder').at(-1) as HTMLSelectElement;
      const optionValues = Array.from(parentSelect.options).map((o) => o.value);
      expect(optionValues).not.toContain('folder-root');
      expect(optionValues).not.toContain('folder-child');
    });

    it('filters tasks on FolderTasksPage and preselects folder on task creation', async () => {
      vi.spyOn(apiClient, 'getFolder').mockResolvedValue({ success: true, data: childFolder });
      vi.spyOn(apiClient, 'listFolders').mockResolvedValue({
        success: true,
        data: [rootFolder, childFolder],
      });
      vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [tagA] });
      const listTasksSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
        success: true,
        data: { items: [makeTask()], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
      });
      const createTaskSpy = vi
        .spyOn(apiClient, 'createTask')
        .mockResolvedValue({ success: true, data: makeTask({ id: 'task-new' }) });

      renderWithQuery(
        <Routes>
          <Route path="/folders/:folderId" element={<FolderTasksPage />} />
        </Routes>,
        '/folders/folder-child',
      );

      expect(await screen.findByText('Solve Graph BFS')).toBeInTheDocument();
      expect(listTasksSpy).toHaveBeenCalledWith(
        expect.objectContaining({ folderId: 'folder-child' }),
      );

      fireEvent.click(screen.getByRole('button', { name: 'Add Task' }));
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Folder Task' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

      await waitFor(() =>
        expect(createTaskSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Folder Task',
            folderIds: ['folder-child'],
          }),
        ),
      );
    });
  });

  describe('TagsPage & TagTasksPage', () => {
    it('supports tag listing, creation, editing, deletion, empty and error states', async () => {
      vi.spyOn(apiClient, 'listTags')
        .mockRejectedValueOnce(
          new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Tag load error' }),
        )
        .mockResolvedValueOnce({ success: true, data: [] })
        .mockResolvedValue({ success: true, data: [tagA, tagB] });

      const createSpy = vi
        .spyOn(apiClient, 'createTag')
        .mockResolvedValue({ success: true, data: tagA });
      const updateSpy = vi
        .spyOn(apiClient, 'updateTag')
        .mockResolvedValue({ success: true, data: { ...tagA, name: 'algorithms' } });
      const deleteSpy = vi
        .spyOn(apiClient, 'deleteTag')
        .mockResolvedValue({ success: true, data: { deleted: true, id: 'tag-1' } });

      renderWithQuery(<TagsPage />);
      expect(await screen.findByText('Tag load error')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('No tags yet')).toBeInTheDocument();

      cleanup();
      renderWithQuery(<TagsPage />);
      expect(await screen.findByText('dsa')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Create Tag' }));
      fireEvent.change(screen.getByLabelText('Tag name'), { target: { value: 'system-design' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create tag' }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));

      fireEvent.click(screen.getByRole('button', { name: 'Edit dsa' }));
      fireEvent.change(screen.getByLabelText('Tag name'), { target: { value: 'algorithms' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(updateSpy).toHaveBeenCalledWith('tag-1', expect.objectContaining({ name: 'algorithms' })),
      );

      fireEvent.click(screen.getByRole('button', { name: 'Delete dsa' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('tag-1'));
    });

    it('filters tasks on TagTasksPage and preselects tag on task creation', async () => {
      vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [tagA, tagB] });
      vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [rootFolder] });
      const listTasksSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
        success: true,
        data: { items: [makeTask()], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
      });
      const createTaskSpy = vi
        .spyOn(apiClient, 'createTask')
        .mockResolvedValue({ success: true, data: makeTask({ id: 'task-tag-new' }) });

      renderWithQuery(
        <Routes>
          <Route path="/tags/:tagId" element={<TagTasksPage />} />
        </Routes>,
        '/tags/tag-1',
      );

      expect(await screen.findByText('Solve Graph BFS')).toBeInTheDocument();
      expect(listTasksSpy).toHaveBeenCalledWith(expect.objectContaining({ tagId: 'tag-1' }));

      fireEvent.click(screen.getByRole('button', { name: 'Add Task' }));
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Tagged Task' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create task' }));

      await waitFor(() =>
        expect(createTaskSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Tagged Task',
            tagIds: ['tag-1'],
          }),
        ),
      );
    });
  });

  describe('Task Relationships & Combined Filtering', () => {
    it('supports multiple folders/tags, individual removal, and combined filtering', async () => {
      const task = makeTask();
      vi.spyOn(apiClient, 'listFolders').mockResolvedValue({
        success: true,
        data: [rootFolder, childFolder],
      });
      vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [tagA, tagB] });
      const listTasksSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
        success: true,
        data: { items: [task], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
      });
      const updateSpy = vi
        .spyOn(apiClient, 'updateTask')
        .mockResolvedValue({ success: true, data: task });

      renderWithQuery(<TasksPage />);
      expect(await screen.findByText('Solve Graph BFS')).toBeInTheDocument();

      // Combined folder + tag filtering
      fireEvent.change(screen.getByLabelText('Filter by folder'), {
        target: { value: 'folder-child' },
      });
      fireEvent.change(screen.getByLabelText('Filter by tag'), {
        target: { value: 'tag-2' },
      });

      await waitFor(() =>
        expect(listTasksSpy).toHaveBeenCalledWith(
          expect.objectContaining({ folderId: 'folder-child', tagId: 'tag-2' }),
        ),
      );

      // Edit task: remove one folder & one tag individually, save -> preserves remaining & omits roadmapNodeIds
      fireEvent.click(screen.getByRole('button', { name: 'Edit Solve Graph BFS' }));
      fireEvent.click(screen.getByRole('button', { name: 'Remove folder Computer Science' }));
      fireEvent.click(screen.getByRole('button', { name: 'Remove tag interview' }));
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalledWith(
          'task-1',
          expect.objectContaining({
            folderIds: ['folder-child'],
            tagIds: ['tag-1'],
          }),
        );
        const sentPayload = updateSpy.mock.calls[0]?.[1];
        expect(sentPayload).not.toHaveProperty('roadmapNodeIds');
      });
    });
  });
});
