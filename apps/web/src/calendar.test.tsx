import { ApiClientError } from '@pls/api-client';
import type { Folder, Tag, Task, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildDueDateIsoForDateKey,
  getCalendarDateKey,
  getMonthGridDays,
  getZonedDayRangeIso,
} from './features/calendar/utils/calendar-dates';
import { apiClient } from './lib/api';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { useAuthStore } from './store/auth';

function makeUser(timeZone = 'UTC'): User {
  return {
    id: 'user-1',
    name: 'Alex Learner',
    email: 'alex@example.com',
    isActive: true,
    preferences: {
      timezone: timeZone,
      theme: 'system',
      revisionIntervals: [1, 3, 7, 15, 30],
      dailySummaryEnabled: false,
      dailySummaryTime: '09:00',
      notificationsEnabled: true,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const folder1: Folder = {
  id: 'folder-1',
  userId: 'user-1',
  name: 'Systems',
  parentId: null,
  position: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tag1: Tag = {
  id: 'tag-1',
  userId: 'user-1',
  name: 'distributed',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const todayTask: Task = {
  id: 'task-today',
  userId: 'user-1',
  title: 'Review Raft Consensus',
  description: 'Read section 5',
  status: 'todo',
  priority: 'high',
  startDate: null,
  dueDate: '2026-12-27T14:00:00.000Z',
  completedAt: null,
  folderIds: ['folder-1'],
  tagIds: ['tag-1'],
  roadmapNodeIds: [],
  recurrence: null,
  estimatedDurationMinutes: 45,
  actualDurationMinutes: null,
  position: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const completedTask: Task = {
  ...todayTask,
  id: 'task-done',
  title: 'Finish Lab 1',
  status: 'completed',
  priority: 'medium',
  dueDate: '2026-12-27T10:00:00.000Z',
  completedAt: '2026-12-27T10:05:00.000Z',
};

const overdueTask: Task = {
  ...todayTask,
  id: 'task-overdue',
  title: 'Submit Problem Set',
  status: 'todo',
  priority: 'urgent',
  dueDate: '2026-12-20T12:00:00.000Z',
};

function renderCalendar(initialPath = '/calendar') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>
        <Routes>
          <Route path="/calendar" element={<CalendarPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Calendar & Scheduling (Milestone 4.7)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-27T15:00:00.000Z'));

    useAuthStore.setState({
      status: 'authenticated',
      user: makeUser('UTC'),
      accessToken: 'token',
    });

    vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [folder1] });
    vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [tag1] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('timezone and calendar date utilities', () => {
    it('classifies midnight-adjacent timestamps in user timezone and handles leap years', () => {
      // 2026-12-27T20:30:00Z is 2026-12-28 02:00 in Asia/Kolkata (+05:30)
      expect(getCalendarDateKey('2026-12-27T20:30:00.000Z', 'Asia/Kolkata')).toBe('2026-12-28');
      // 2026-12-28T03:00:00Z is 2026-12-27 22:00 in America/New_York (-05:00)
      expect(getCalendarDateKey('2026-12-28T03:00:00.000Z', 'America/New_York')).toBe('2026-12-27');

      const { startIso, endIso } = getZonedDayRangeIso('2026-12-27', 'Asia/Kolkata');
      expect(startIso).toBe('2026-12-26T18:30:00.000Z');
      expect(endIso).toBe('2026-12-27T18:29:59.999Z');

      // Leap year Feb 2024 includes 2024-02-29
      const feb2024 = getMonthGridDays(2024, 2);
      expect(feb2024).toContain('2024-02-29');

      // Preserves time-of-day in timezone when rescheduling
      const rescheduled = buildDueDateIsoForDateKey(
        '2026-12-29',
        'UTC',
        '2026-12-27T14:30:00.000Z',
      );
      expect(rescheduled).toBe('2026-12-29T14:30:00.000Z');
    });
  });

  it('renders month view, highlights today, places tasks on due dates, and supports month navigation', async () => {
    const listSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: {
        items: [todayTask, overdueTask],
        meta: { page: 1, limit: 100, total: 2, totalPages: 1 },
      },
    });

    renderCalendar();

    expect(await screen.findByTestId('calendar-day-2026-12-27')).toHaveAttribute('data-today', 'true');
    expect(screen.getByText('December 2026')).toBeInTheDocument();
    expect(screen.getAllByText('Review Raft Consensus').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Submit Problem Set').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    expect(await screen.findByText('January 2027')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByText('December 2026')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByText('November 2026')).toBeInTheDocument();
    expect(listSpy).toHaveBeenCalled();
  });

  it('switches between Month, Week, and Day views and displays completed/overdue tasks and empty states', async () => {
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: {
        items: [todayTask, completedTask, overdueTask],
        meta: { page: 1, limit: 100, total: 3, totalPages: 1 },
      },
    });

    renderCalendar();
    await screen.findByTestId('calendar-day-2026-12-27');

    // Week view
    fireEvent.click(screen.getByRole('tab', { name: 'Week' }));
    expect(await screen.findByTestId('calendar-week-day-2026-12-27')).toBeInTheDocument();
    expect(screen.getByText('2 tasks')).toBeInTheDocument();
    expect(screen.getByText('1 done')).toBeInTheDocument();

    // Day view on 2026-12-27
    fireEvent.click(screen.getByRole('tab', { name: 'Day' }));
    expect(await screen.findByText('2 scheduled')).toBeInTheDocument();
    expect(screen.getByText('Finish Lab 1')).toBeInTheDocument();

    // Navigate to 2026-12-20 to verify Overdue badge
    for (let i = 0; i < 7; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    }
    expect(await screen.findByText('Submit Problem Set')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('1 overdue')).toBeInTheDocument();

    // Navigate to empty day 2026-12-19
    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect(await screen.findByText('No tasks scheduled for this day')).toBeInTheDocument();
  });

  it('creates a task from a calendar date with pre-filled dueDate', async () => {
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } },
    });
    const createSpy = vi
      .spyOn(apiClient, 'createTask')
      .mockResolvedValue({ success: true, data: todayTask });

    renderCalendar();
    await screen.findByTestId('calendar-day-2026-12-29');

    fireEvent.click(screen.getByRole('button', { name: 'Add task on 2026-12-29' }));
    fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Study Paxos' } });
    fireEvent.click(screen.getByRole('button', { name: /create task/i }));

    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Study Paxos',
          dueDate: expect.stringContaining('2026-12-29'),
        }),
      ),
    );
  });

  it('reschedules a task via drag-and-drop and handles API errors', async () => {
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: {
        items: [todayTask],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      },
    });
    const updateSpy = vi
      .spyOn(apiClient, 'updateTask')
      .mockResolvedValueOnce({
        success: true,
        data: { ...todayTask, dueDate: '2026-12-29T14:00:00.000Z' },
      })
      .mockRejectedValueOnce(
        new ApiClientError(400, {
          code: 'VALIDATION_ERROR',
          message: 'dueDate cannot be earlier than startDate',
        }),
      );

    renderCalendar();
    const pill = (await screen.findAllByTestId('calendar-task-task-today'))[0]!;
    const targetDay = screen.getByTestId('calendar-day-2026-12-29');

    const dataTransfer = {
      data: {} as Record<string, string>,
      setData(key: string, val: string) {
        this.data[key] = val;
      },
      getData(key: string) {
        return this.data[key] ?? '';
      },
      effectAllowed: 'move',
    };

    fireEvent.dragStart(pill, { dataTransfer });
    fireEvent.dragOver(targetDay, { dataTransfer });
    fireEvent.drop(targetDay, { dataTransfer });

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith('task-today', {
        dueDate: '2026-12-29T14:00:00.000Z',
      }),
    );
    expect(
      await screen.findByText(/Rescheduled "Review Raft Consensus" to Tuesday, December 29, 2026/),
    ).toBeInTheDocument();

    // Second drop triggers API error feedback
    const anotherDay = screen.getByTestId('calendar-day-2026-12-28');
    const updatedPill = screen.getAllByTestId('calendar-task-task-today')[0]!;
    fireEvent.dragStart(updatedPill, { dataTransfer });
    fireEvent.drop(anotherDay, { dataTransfer });

    expect(
      await screen.findByText('dueDate cannot be earlier than startDate'),
    ).toBeInTheDocument();
  });

  it('passes status and priority filters and handles API error state with retry', async () => {
    const listSpy = vi
      .spyOn(apiClient, 'listTasks')
      .mockRejectedValueOnce(
        new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Calendar load error' }),
      )
      .mockResolvedValue({
        success: true,
        data: { items: [todayTask], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      });

    renderCalendar();

    expect(await screen.findByText('Calendar load error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('December 2026')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Filter calendar by status'), {
      target: { value: 'todo' },
    });
    fireEvent.change(screen.getByLabelText('Filter calendar by priority'), {
      target: { value: 'high' },
    });

    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          status: 'todo',
          priority: 'high',
        }),
      ),
    );
  });

  it('updates title, grid, and task query date range on Previous/Next/Today in Month, Week, and Day views', async () => {
    const listSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [todayTask], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    });

    renderCalendar();
    await screen.findByTestId('calendar-day-2026-12-27');

    // Month view: rapid consecutive Next clicks advance 2 months (Dec 2026 -> Feb 2027)
    const nextMonthBtn = screen.getByRole('button', { name: 'Next month' });
    fireEvent.click(nextMonthBtn);
    fireEvent.click(nextMonthBtn);

    expect(await screen.findByText('February 2027')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-day-2027-02-15')).toBeInTheDocument();
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          dueAfter: expect.stringContaining('2027-01-31'),
          dueBefore: expect.stringContaining('2027-03-06'),
        }),
      ),
    );

    // Previous month -> January 2027
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(await screen.findByText('January 2027')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-day-2027-01-15')).toBeInTheDocument();

    // Today returns to December 2026
    fireEvent.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByText('December 2026')).toBeInTheDocument();
    expect(screen.getByTestId('calendar-day-2026-12-27')).toHaveAttribute('data-today', 'true');

    // Week view navigation
    fireEvent.click(screen.getByRole('tab', { name: 'Week' }));
    expect(await screen.findByTestId('calendar-week-day-2026-12-27')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next week' }));
    expect(await screen.findByTestId('calendar-week-day-2027-01-03')).toBeInTheDocument();
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          dueAfter: '2027-01-03T00:00:00.000Z',
          dueBefore: '2027-01-09T23:59:59.999Z',
        }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
    expect(await screen.findByTestId('calendar-week-day-2026-12-27')).toBeInTheDocument();

    // Day view navigation
    fireEvent.click(screen.getByRole('tab', { name: 'Day' }));
    expect((await screen.findAllByText('Sunday, December 27, 2026')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Next day' }));
    expect((await screen.findAllByText('Monday, December 28, 2026')).length).toBeGreaterThan(0);
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          dueAfter: '2026-12-28T00:00:00.000Z',
          dueBefore: '2026-12-28T23:59:59.999Z',
        }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Previous day' }));
    expect((await screen.findAllByText('Sunday, December 27, 2026')).length).toBeGreaterThan(0);
  });

  it('supports folder/tag filters, clear filters, leap-year rendering, recurring/startDate display, and Dashboard calendar link', async () => {
    const recurringTask: Task = {
      ...todayTask,
      id: 'task-rec',
      title: 'Daily Standup',
      startDate: '2024-02-15T08:30:00.000Z',
      dueDate: '2024-02-15T14:00:00.000Z',
      recurrence: { frequency: 'daily', interval: 1 },
    };

    const listSpy = vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [recurringTask], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listRoadmaps').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });

    // Leap-year date rendering (Feb 2024)
    vi.setSystemTime(new Date('2024-02-15T12:00:00.000Z'));
    renderCalendar();
    expect(await screen.findByTestId('calendar-day-2024-02-29')).toBeInTheDocument();
    expect(screen.getByText('February 2024')).toBeInTheDocument();

    // Folder & tag filters + Clear filters preserve current month
    fireEvent.change(screen.getByLabelText('Filter calendar by folder'), {
      target: { value: 'folder-1' },
    });
    fireEvent.change(screen.getByLabelText('Filter calendar by tag'), {
      target: { value: 'tag-1' },
    });

    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ folderId: 'folder-1', tagId: 'tag-1' }),
      ),
    );
    expect(screen.getByText('February 2024')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.not.objectContaining({ folderId: 'folder-1', tagId: 'tag-1' }),
      ),
    );

    // Recurring task & startDate display in DayView
    fireEvent.click(screen.getByRole('tab', { name: 'Day' }));
    expect(await screen.findByText('Daily Standup')).toBeInTheDocument();
    expect(screen.getByText('Repeats daily')).toBeInTheDocument();
    expect(screen.getByText(/Starts 8:30 AM/)).toBeInTheDocument();

    // Dashboard Upcoming Deadlines -> View calendar link
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('link', { name: 'View calendar' })).toHaveAttribute(
      'href',
      '/calendar',
    );
  });
});
