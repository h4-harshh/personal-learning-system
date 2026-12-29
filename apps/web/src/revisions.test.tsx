import { ApiClientError } from '@pls/api-client';
import type { Revision, Task, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './lib/api';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { RevisionsPage } from './pages/RevisionsPage';
import { SettingsPage } from './pages/SettingsPage';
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
      revisionIntervals: [1, 3, 7, 28, 90],
      dailySummaryEnabled: false,
      dailySummaryTime: '09:00',
      notificationsEnabled: true,
    },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

const task1: Task = {
  id: 'task-1',
  userId: 'user-1',
  title: 'Review Raft Consensus',
  status: 'todo',
  priority: 'high',
  startDate: null,
  dueDate: '2026-12-27T14:00:00.000Z',
  completedAt: null,
  folderIds: [],
  tagIds: [],
  roadmapNodeIds: [],
  recurrence: null,
  estimatedDurationMinutes: 30,
  actualDurationMinutes: null,
  position: 0,
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

const revToday: Revision = {
  id: 'rev-1',
  userId: 'user-1',
  sourceType: 'task',
  taskId: 'task-1',
  roadmapNodeId: null,
  sourceTitle: 'Review Raft Consensus',
  revisionNumber: 1,
  intervalDays: 1,
  scheduledDate: '2026-12-27T10:00:00.000Z',
  status: 'pending',
  completedAt: null,
  scheduleFinished: false,
  createdAt: '2026-12-26T10:00:00.000Z',
  updatedAt: '2026-12-26T10:00:00.000Z',
};

const rev2: Revision = {
  ...revToday,
  id: 'rev-2',
  revisionNumber: 2,
  intervalDays: 3,
  scheduledDate: '2026-12-29T10:00:00.000Z',
};

function renderWithQuery(ui: React.ReactElement, initialPath = '/revisions') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Revision Reminder System (Milestone 4.8)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-27T15:00:00.000Z'));

    useAuthStore.setState({
      status: 'authenticated',
      user: makeUser('UTC'),
      accessToken: 'token',
    });

    vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listRoadmaps').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [task1], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('supports Today, Overdue, Upcoming, Completed tabs, timezone boundaries, complete, cancel, and schedule creation', async () => {
    useAuthStore.setState({
      status: 'authenticated',
      user: makeUser('Asia/Kolkata'),
      accessToken: 'token',
    });

    const listSpy = vi
      .spyOn(apiClient, 'listRevisions')
      .mockRejectedValueOnce(
        new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Revisions load error' }),
      )
      .mockResolvedValue({
        success: true,
        data: { items: [revToday], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } },
      });

    const completeSpy = vi.spyOn(apiClient, 'completeRevision').mockResolvedValue({
      success: true,
      data: {
        completedRevision: { ...revToday, status: 'completed', completedAt: '2026-12-27T15:00:00.000Z' },
        nextRevision: rev2,
        scheduleFinished: false,
      },
    });
    const cancelSpy = vi.spyOn(apiClient, 'cancelRevision').mockResolvedValue({
      success: true,
      data: { ...revToday, status: 'cancelled' },
    });
    const createSpy = vi.spyOn(apiClient, 'createRevisionSchedule').mockResolvedValue({
      success: true,
      data: revToday,
    });

    renderWithQuery(
      <Routes>
        <Route path="/revisions" element={<RevisionsPage />} />
      </Routes>,
    );

    expect(await screen.findByText('Revisions load error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Review Raft Consensus')).toBeInTheDocument();
    // Asia/Kolkata (+05:30) day boundary for 2026-12-27 starts at 2026-12-26T18:30:00.000Z
    expect(listSpy).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: 'pending',
        dueAfter: '2026-12-26T18:30:00.000Z',
        dueBefore: '2026-12-27T18:29:59.999Z',
      }),
    );

    // Complete Revision 1 -> schedules Revision 2
    fireEvent.click(screen.getByRole('button', { name: 'Complete revision for Review Raft Consensus' }));
    await waitFor(() => expect(completeSpy).toHaveBeenCalledWith('rev-1'));
    expect(await screen.findByText(/Completed Revision 1\. Revision 2 scheduled/)).toBeInTheDocument();

    // Cancel revision
    fireEvent.click(screen.getByRole('button', { name: 'Cancel revision for Review Raft Consensus' }));
    await waitFor(() => expect(cancelSpy).toHaveBeenCalledWith('rev-1'));

    // Switch tabs
    fireEvent.click(screen.getByRole('tab', { name: 'Overdue' }));
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'pending', dueBefore: '2026-12-26T18:29:59.999Z' }),
      ),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Upcoming' }));
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'pending', dueAfter: '2026-12-27T18:30:00.000Z' }),
      ),
    );

    fireEvent.click(screen.getByRole('tab', { name: 'Completed' }));
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: 'completed', sortBy: 'completedAt' }),
      ),
    );

    // Schedule new revision via dialog
    fireEvent.click(screen.getByRole('button', { name: 'Schedule Revision' }));
    fireEvent.change(screen.getByLabelText('Select Task'), { target: { value: 'task-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Start Schedule' }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledWith({ taskId: 'task-1' }));
  });

  it('integrates Revision Reminders into DashboardPage', async () => {
    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: { items: [revToday], meta: { page: 1, limit: 5, total: 1, totalPages: 1 } },
    });
    const completeSpy = vi.spyOn(apiClient, 'completeRevision').mockResolvedValue({
      success: true,
      data: {
        completedRevision: { ...revToday, status: 'completed' },
        nextRevision: rev2,
        scheduleFinished: false,
      },
    });

    renderWithQuery(
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
      </Routes>,
      '/dashboard',
    );

    expect(await screen.findByText('Revision Reminders')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all revisions' })).toHaveAttribute(
      'href',
      '/revisions',
    );

    const completeBtns = await screen.findAllByRole('button', { name: 'Complete' });
    fireEvent.click(completeBtns[0]!);
    await waitFor(() => expect(completeSpy).toHaveBeenCalledWith('rev-1'));
  });

  it('displays scheduled revisions in CalendarPage and allows marking them completed', async () => {
    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: { items: [revToday], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    });
    const completeSpy = vi.spyOn(apiClient, 'completeRevision').mockResolvedValue({
      success: true,
      data: {
        completedRevision: { ...revToday, status: 'completed' },
        nextRevision: rev2,
        scheduleFinished: false,
      },
    });

    renderWithQuery(
      <Routes>
        <Route path="/calendar" element={<CalendarPage />} />
      </Routes>,
      '/calendar',
    );

    const revPill = (await screen.findAllByTestId('calendar-revision-rev-1'))[0]!;
    fireEvent.click(revPill);

    expect(await screen.findByText(/Spaced-repetition Revision 1 of 5/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark Completed' }));
    await waitFor(() => expect(completeSpy).toHaveBeenCalledWith('rev-1'));
  });

  it('places completed Revision 1 next revision (Revision 2, +2 days) on the correct calendar date', async () => {
    vi.spyOn(apiClient, 'listRevisions')
      .mockResolvedValueOnce({
        success: true,
        data: { items: [revToday], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      })
      .mockResolvedValue({
        success: true,
        data: { items: [rev2], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
      });
    vi.spyOn(apiClient, 'completeRevision').mockResolvedValue({
      success: true,
      data: {
        completedRevision: { ...revToday, status: 'completed' },
        nextRevision: rev2,
        scheduleFinished: false,
      },
    });

    renderWithQuery(
      <Routes>
        <Route path="/calendar" element={<CalendarPage />} />
      </Routes>,
      '/calendar',
    );

    const revPill = (await screen.findAllByTestId('calendar-revision-rev-1'))[0]!;
    fireEvent.click(revPill);
    fireEvent.click(screen.getByRole('button', { name: 'Mark Completed' }));

    // rev2 is scheduled for 2026-12-29 (+2 days from Dec 27), not Dec 28
    const rev2Pill = await screen.findByTestId('calendar-revision-rev-2');
    const dec29Cell = screen.getByTestId('calendar-day-2026-12-29');
    expect(dec29Cell).toContainElement(rev2Pill);
  });

  it('supports All tab, search, and quick snooze on RevisionsPage', async () => {
    const listSpy = vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: {
        items: [{ ...revToday, taskPriority: 'high' }],
        meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
      },
    });
    const snoozeSpy = vi.spyOn(apiClient, 'rescheduleRevision').mockResolvedValue({
      success: true,
      data: { ...revToday, scheduledDate: '2026-12-28T10:00:00.000Z' },
    });

    renderWithQuery(
      <Routes>
        <Route path="/revisions" element={<RevisionsPage />} />
      </Routes>,
      '/revisions',
    );

    expect(await screen.findByText('Review Raft Consensus')).toBeInTheDocument();
    expect(screen.getByText('high')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'All' }));
    await waitFor(() =>
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 1, limit: 20 })),
    );

    fireEvent.change(screen.getByLabelText('Search revisions'), {
      target: { value: 'Dynamic' },
    });
    await waitFor(() =>
      expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ search: 'Dynamic' })),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Snooze revision for Review Raft Consensus' }));
    await waitFor(() => expect(snoozeSpy).toHaveBeenCalledWith('rev-1', { snoozeDays: 1 }));
  });

  it('filters calendar items independently between tasks and revisions', async () => {
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 'task-cal-1',
            userId: 'user-1',
            title: 'Regular Calendar Task',
            status: 'todo',
            priority: 'medium',
            startDate: null,
            dueDate: '2026-12-27T10:00:00.000Z',
            completedAt: null,
            folderIds: [],
            tagIds: [],
            roadmapNodeIds: [],
            recurrence: null,
            estimatedDurationMinutes: null,
            actualDurationMinutes: null,
            position: 0,
            createdAt: '2026-12-26T00:00:00.000Z',
            updatedAt: '2026-12-26T00:00:00.000Z',
          },
        ],
        meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
      },
    });
    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: { items: [revToday], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    });

    renderWithQuery(
      <Routes>
        <Route path="/calendar" element={<CalendarPage />} />
      </Routes>,
      '/calendar',
    );

    expect((await screen.findAllByText('Regular Calendar Task')).length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('calendar-revision-rev-1').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Filter calendar by item type'), {
      target: { value: 'tasks' },
    });
    expect(screen.queryByTestId('calendar-revision-rev-1')).not.toBeInTheDocument();
    expect(screen.getAllByText('Regular Calendar Task').length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText('Filter calendar by item type'), {
      target: { value: 'revisions' },
    });
    expect(screen.queryByText('Regular Calendar Task')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('calendar-revision-rev-1').length).toBeGreaterThan(0);
  });

  it('validates and saves custom revision intervals in SettingsPage', async () => {
    vi.spyOn(apiClient, 'getProfile').mockResolvedValue({
      success: true,
      data: makeUser('UTC'),
    });
    vi.spyOn(apiClient, 'getPreferences').mockResolvedValue({
      success: true,
      data: makeUser('UTC').preferences,
    });
    const updatePrefSpy = vi.spyOn(apiClient, 'updatePreferences').mockResolvedValue({
      success: true,
      data: { ...makeUser('UTC').preferences, revisionIntervals: [2, 5, 14] },
    });

    renderWithQuery(
      <Routes>
        <Route path="/settings" element={<SettingsPage />} />
      </Routes>,
      '/settings',
    );

    const intervalsInput = await screen.findByLabelText('Revision intervals (days, comma-separated)');
    fireEvent.change(intervalsInput, { target: { value: '1, 3, 3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/duplicates/i);

    fireEvent.change(intervalsInput, { target: { value: '14, 2, 5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }));
    await waitFor(() =>
      expect(updatePrefSpy).toHaveBeenCalledWith(
        expect.objectContaining({ revisionIntervals: [2, 5, 14] }),
      ),
    );
  });

  it('renders dynamic revision badge denominators for 5-interval, custom-length, and legacy schedules', async () => {
    const revFive: Revision = {
      ...revToday,
      id: 'rev-five',
      sourceTitle: 'Five Interval Topic',
      intervalsSnapshot: [1, 3, 7, 28, 90],
    };
    const revThree: Revision = {
      ...revToday,
      id: 'rev-three',
      sourceTitle: 'Three Interval Topic',
      intervalsSnapshot: [2, 5, 14],
    };
    const revLegacy: Revision = {
      ...revToday,
      id: 'rev-legacy',
      sourceTitle: 'Legacy Snapshot Topic',
    };
    delete revLegacy.intervalsSnapshot;

    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: {
        items: [revFive, revThree, revLegacy],
        meta: { page: 1, limit: 20, total: 3, totalPages: 1 },
      },
    });

    renderWithQuery(
      <Routes>
        <Route path="/revisions" element={<RevisionsPage />} />
      </Routes>,
      '/revisions',
    );

    expect(await screen.findByText('Three Interval Topic')).toBeInTheDocument();
    expect(screen.getByText('Rev 1/3')).toBeInTheDocument();
    expect(screen.getAllByText('Rev 1/5')).toHaveLength(2);

    // Open detail dialog for 3-interval schedule
    fireEvent.click(screen.getByText('Three Interval Topic'));
    expect(await screen.findByText('Spaced-repetition Revision 1 of 3')).toBeInTheDocument();
    expect(screen.getByText('Revision 1/3')).toBeInTheDocument();
  });

  it('renders dynamic revision badge denominators in DashboardPage and CalendarRevisionPill', async () => {
    const revThree: Revision = {
      ...revToday,
      id: 'rev-cal-3',
      sourceTitle: 'Custom Dash Topic',
      intervalsSnapshot: [2, 5, 14],
    };

    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: { items: [revThree], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    });

    const { unmount } = renderWithQuery(
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
      </Routes>,
      '/dashboard',
    );

    expect((await screen.findAllByText('Rev 1/3')).length).toBeGreaterThan(0);
    unmount();

    renderWithQuery(
      <Routes>
        <Route path="/calendar" element={<CalendarPage />} />
      </Routes>,
      '/calendar',
    );

    const pills = await screen.findAllByTestId('calendar-revision-rev-cal-3');
    expect(pills[0]).toHaveAttribute('title', 'Rev 1/3: Custom Dash Topic');
  });
});
