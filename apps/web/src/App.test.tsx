import type { User } from '@pls/shared-types';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AuthGuard } from './components/auth/AuthGuard';
import { AppShell } from './components/layout/AppShell';
import { ConfirmDialog, Tabs } from './components/ui';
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
    window.localStorage.clear();
    useAuthStore.setState({ user: null, accessToken: null, status: 'idle' });
    useThemeStore.getState().setTheme('light');
  });

  it('redirects unauthenticated users to /login', async () => {
    useAuthStore.setState({ user: null, accessToken: null, status: 'unauthenticated' });
    window.history.pushState({}, '', '/dashboard');

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('renders AppShell, navigation links, and Dashboard placeholders when authenticated', () => {
    useAuthStore.getState().setSession(mockUser, 'access-token-in-memory');

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route element={<AuthGuard />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My Tasks' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Calendar' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Folders' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Learning Roadmaps' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Settings' })).toBeInTheDocument();

    expect(screen.getByText("Today's Tasks")).toBeInTheDocument();
    expect(screen.getByText('Upcoming Deadlines')).toBeInTheDocument();
    expect(screen.getByText('Learning Progress')).toBeInTheDocument();
    expect(screen.getByText('Recent Notes')).toBeInTheDocument();
  });

  it('toggles light/dark theme and persists preference', () => {
    useAuthStore.getState().setSession(mockUser, 'access-token-in-memory');

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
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
});
