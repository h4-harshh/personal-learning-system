import type { User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AuthGuard } from './components/auth/AuthGuard';
import { AppShell } from './components/layout/AppShell';
import { ConfirmDialog, Tabs } from './components/ui';
import { apiClient } from './lib/api';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { useAuthStore } from './store/auth';
import { useThemeStore } from './store/theme';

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

describe('Web Application Foundation', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    useAuthStore.setState({ user: null, accessToken: null, status: 'idle' });
    useThemeStore.getState().setTheme('light');

    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 10, total: 0, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listRoadmaps').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });
  });

  it('redirects unauthenticated users to /login', async () => {
    useAuthStore.setState({ user: null, accessToken: null, status: 'unauthenticated' });
    window.history.pushState({}, '', '/dashboard');

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('renders AppShell, navigation links, and Dashboard sections when authenticated', async () => {
    useAuthStore.getState().setSession(mockUser, 'access-token-in-memory');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route element={<AuthGuard />}>
              <Route element={<AppShell />}>
                <Route path="/dashboard" element={<DashboardPage />} />
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const nav = within(screen.getByRole('navigation', { name: 'Main navigation' }));
    expect(nav.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'My Tasks' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Calendar' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Folders' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Tags' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Learning Roadmaps' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Notes' })).toBeInTheDocument();
    expect(nav.getByRole('link', { name: 'Settings' })).toBeInTheDocument();

    expect(await screen.findByText("Today's Tasks", { selector: 'h3' })).toBeInTheDocument();
    expect(screen.getByText('Upcoming Deadlines')).toBeInTheDocument();
    expect(screen.getByText('Learning Progress')).toBeInTheDocument();
    expect(screen.getByText('Recent Notes')).toBeInTheDocument();
  });

  it('toggles light/dark theme and persists preference', () => {
    useAuthStore.getState().setSession(mockUser, 'access-token-in-memory');
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const toggle = screen.getByRole('button', { name: 'Toggle theme' });
    fireEvent.click(toggle);

    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem('pls_theme')).toBe('dark');
  });

  it('renders reusable Tabs and ConfirmDialog primitives', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();

    render(
      <div>
        <Tabs
          items={[
            { id: 'one', label: 'First', content: <span>First Panel</span> },
            { id: 'two', label: 'Second', content: <span>Second Panel</span> },
          ]}
        />
        <ConfirmDialog
          open
          onClose={onClose}
          onConfirm={onConfirm}
          title="Delete item"
          description="Are you sure?"
          confirmLabel="Delete"
        />
      </div>,
    );

    expect(screen.getByText('First Panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Second' }));
    expect(screen.getByText('Second Panel')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders 404 NotFoundPage fallback for invalid authenticated routes', async () => {
    useAuthStore.getState().setSession(mockUser, 'access-token-in-memory');
    window.history.pushState({}, '', '/nonexistent-route-xyz');

    render(<App />);
    expect(await screen.findByText('404 — Page not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute(
      'href',
      '/dashboard',
    );
  });

  it('searches across tasks, roadmaps, and notes in Header Quick Search', async () => {
    useAuthStore.getState().setSession(mockUser, 'access-token-in-memory');
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: {
        items: [
          {
            id: 't-qs-1',
            userId: 'user-1',
            title: 'Quick Search Task Match',
            status: 'todo',
            priority: 'medium',
            startDate: null,
            dueDate: null,
            completedAt: null,
            folderIds: [],
            tagIds: [],
            roadmapNodeIds: [],
            recurrence: null,
            estimatedDurationMinutes: null,
            actualDurationMinutes: null,
            position: 0,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        meta: { page: 1, limit: 5, total: 1, totalPages: 1 },
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/dashboard']}>
          <Routes>
            <Route element={<AuthGuard />}>
              <Route element={<AppShell />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/tasks" element={<div>Tasks View</div>} />
              </Route>
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Search workspace' }));
    const dialog = await screen.findByRole('dialog', { name: 'Quick Search' });
    const searchInput = within(dialog).getByLabelText('Quick search input');
    fireEvent.change(searchInput, { target: { value: 'Quick' } });

    expect(await within(dialog).findByText('Quick Search Task Match')).toBeInTheDocument();
  });
});
