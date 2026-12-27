import { ApiClientError } from '@pls/api-client';
import type { Task, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getDayBoundaries } from './features/tasks/utils/date-boundaries';
import { apiClient } from './lib/api';
import { DashboardPage } from './pages/DashboardPage';
import { TasksPage } from './pages/TasksPage';
import { useAuthStore } from './store/auth';

const mockUser: User = {
  id: 'user-1',
  name: 'Alex Learner',
  email: 'alex@example.com',
  isActive: true,
  preferences: {
    timezone: 'Asia/Kolkata',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 15, 30],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    userId: 'user-1',
    title: 'Implement binary search',
    description: 'Practice lower_bound and upper_bound',
    status: 'todo',
    priority: 'high',
    startDate: null,
    dueDate: '2026-12-26T14:00:00.000Z',
    completedAt: null,
    folderIds: ['folder-1'],
    tagIds: ['tag-1'],
    roadmapNodeIds: [],
    recurrence: null,
    estimatedDurationMinutes: 45,
    actualDurationMinutes: null,
    position: 0,
    createdAt: '2026-12-26T08:00:00.000Z',
    updatedAt: '2026-12-26T08:00:00.000Z',
    ...overrides,
  };
}

function renderWithQuery(ui: React.ReactNode) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Tasks & Dashboard (Milestone 4.3)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().setSession(mockUser, 'access-token');
    vi.spyOn(apiClient, 'listFolders').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'folder-1',
          userId: 'user-1',
          name: 'Algorithms',
          parentId: null,
          position: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    vi.spyOn(apiClient, 'listTags').mockResolvedValue({
      success: true,
      data: [
        {
          id: 'tag-1',
          userId: 'user-1',
          name: 'dsa',
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
  });

  describe('TasksPage', () => {
    it('renders tasks, handles empty and error states', async () => {
      const listSpy = vi
        .spyOn(apiClient, 'listTasks')
        .mockRejectedValueOnce(
          new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Server error' }),
        )
        .mockResolvedValueOnce({
          success: true,
          data: { items: [], meta: { page: 1, limit: 15, total: 0, totalPages: 1 } },
        })
        .mockResolvedValue({
          success: true,
          data: {
            items: [makeTask()],
            meta: { page: 1, limit: 15, total: 1, totalPages: 1 },
          },
        });

      renderWithQuery(<TasksPage />);

      expect(await screen.findByText('Server error')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('No tasks found')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Search tasks'), { target: { value: 'binary' } });
      expect(await screen.findByText('Implement binary search')).toBeInTheDocument();
      expect(listSpy).toHaveBeenCalled();
    });

    it('creates, edits, completes/reopens, and deletes tasks', async () => {
      const task = makeTask();
      vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
        success: true,
        data: { items: [task], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
      });
      const createSpy = vi
        .spyOn(apiClient, 'createTask')
        .mockResolvedValue({ success: true, data: makeTask({ id: 'task-2', title: 'New Task' }) });
      const updateSpy = vi
        .spyOn(apiClient, 'updateTask')
        .mockResolvedValue({ success: true, data: { ...task, status: 'completed' } });
      const deleteSpy = vi
        .spyOn(apiClient, 'deleteTask')
        .mockResolvedValue({ success: true, data: { deleted: true, id: task.id } });

      renderWithQuery(<TasksPage />);
      expect(await screen.findByText('Implement binary search')).toBeInTheDocument();

      // Create task with validation check
      fireEvent.click(screen.getByRole('button', { name: 'Add Task' }));
      fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
      expect(await screen.findByText('Task title is required')).toBeInTheDocument();
      expect(createSpy).not.toHaveBeenCalled();

      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'New Task' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));

      // Complete task
      fireEvent.click(screen.getByRole('button', { name: 'Complete Implement binary search' }));
      await waitFor(() =>
        expect(updateSpy).toHaveBeenCalledWith('task-1', { status: 'completed' }),
      );

      // Edit task and verify existing folderIds/tagIds are preserved
      fireEvent.click(screen.getByRole('button', { name: 'Edit Implement binary search' }));
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Updated Title' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(updateSpy).toHaveBeenCalledWith(
          'task-1',
          expect.objectContaining({
            title: 'Updated Title',
            folderIds: ['folder-1'],
            tagIds: ['tag-1'],
          }),
        ),
      );

      // Delete task with confirmation
      fireEvent.click(screen.getByRole('button', { name: 'Delete Implement binary search' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('task-1'));
    });

    it('passes filters, sorting, and pagination parameters to backend', async () => {
      const listSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
        success: true,
        data: {
          items: [makeTask()],
          meta: { page: 1, limit: 15, total: 30, totalPages: 2 },
        },
      });

      renderWithQuery(<TasksPage />);
      await screen.findByText('Implement binary search');

      fireEvent.change(screen.getByLabelText('Filter by priority'), {
        target: { value: 'urgent' },
      });
      fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'priority' } });
      fireEvent.change(screen.getByLabelText('Sort order'), { target: { value: 'asc' } });
      fireEvent.click(screen.getByRole('button', { name: 'Next' }));

      await waitFor(() => {
        const lastCall = listSpy.mock.calls.at(-1)?.[0];
        expect(lastCall).toMatchObject({
          priority: 'urgent',
          sortBy: 'priority',
          sortOrder: 'asc',
          page: 2,
          limit: 15,
        });
      });
    });
  });

  describe('DashboardPage & Timezone Boundaries', () => {
    it('computes timezone-aware day boundaries accurately', () => {
      // 2026-12-26T20:00:00Z is 2026-12-27T01:30:00+05:30 in Asia/Kolkata
      const instant = new Date('2026-12-26T20:00:00.000Z');
      const ist = getDayBoundaries('Asia/Kolkata', instant);
      const utc = getDayBoundaries('UTC', instant);

      expect(ist.startOfTodayIso).toBe('2026-12-26T18:30:00.000Z');
      expect(utc.startOfTodayIso).toBe('2026-12-26T00:00:00.000Z');
    });

    it('renders summary counts, today tasks, upcoming deadlines, and quick toggle', async () => {
      const todayTask = makeTask({ id: 't-today', title: 'Today Task' });
      const upcomingTask = makeTask({ id: 't-up', title: 'Upcoming Task' });

      vi.spyOn(apiClient, 'listTasks').mockImplementation(async (query) => {
        if (query?.dueAfter && query?.dueBefore) {
          return {
            success: true,
            data: { items: [todayTask], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } },
          };
        }
        if (query?.status === 'todo' && query?.dueAfter) {
          return {
            success: true,
            data: { items: [upcomingTask], meta: { page: 1, limit: 5, total: 1, totalPages: 1 } },
          };
        }
        if (query?.status === 'todo' && query?.dueBefore) {
          return {
            success: true,
            data: { items: [], meta: { page: 1, limit: 1, total: 2, totalPages: 2 } },
          };
        }
        if (query?.status === 'todo') {
          return {
            success: true,
            data: { items: [], meta: { page: 1, limit: 1, total: 4, totalPages: 4 } },
          };
        }
        if (query?.status === 'in_progress') {
          return {
            success: true,
            data: { items: [], meta: { page: 1, limit: 1, total: 1, totalPages: 1 } },
          };
        }
        return {
          success: true,
          data: { items: [], meta: { page: 1, limit: 1, total: 5, totalPages: 5 } },
        };
      });

      vi.spyOn(apiClient, 'listRoadmaps').mockResolvedValue({ success: true, data: [] });
      vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
        success: true,
        data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
      });

      const updateSpy = vi
        .spyOn(apiClient, 'updateTask')
        .mockResolvedValue({ success: true, data: { ...todayTask, status: 'completed' } });

      renderWithQuery(<DashboardPage />);

      expect(await screen.findByText('Welcome back, Alex Learner')).toBeInTheDocument();
      expect(await screen.findByText('Today Task')).toBeInTheDocument();
      expect(await screen.findByText('Upcoming Task')).toBeInTheDocument();
      expect(screen.getByText(/5 pending, 5 completed \(50% completion rate\)/)).toBeInTheDocument();
      expect(screen.getByText('No roadmaps yet')).toBeInTheDocument();
      expect(screen.getByText('No notes yet')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Complete Today Task' }));
      await waitFor(() =>
        expect(updateSpy).toHaveBeenCalledWith('t-today', { status: 'completed' }),
      );
    });
  });
});
