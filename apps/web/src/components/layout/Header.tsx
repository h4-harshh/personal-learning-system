import { useQuery } from '@tanstack/react-query';
import {
  CheckSquare,
  FileText,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Search,
  Settings,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { apiClient, logoutAuthSession } from '../../lib/api';
import { useAppUiStore } from '../../store/app-ui';
import { useAuthStore } from '../../store/auth';
import { useThemeStore } from '../../store/theme';
import {
  Breadcrumbs,
  Button,
  Dialog,
  DropdownMenu,
  Input,
  Tooltip,
  type DropdownMenuItem,
} from '../ui';
import { ROUTE_META } from './nav-config';

export function Header() {
  const location = useLocation();
  const navigate = useNavigate();
  const setMobileNavOpen = useAppUiStore((s) => s.setMobileNavOpen);
  const searchOpen = useAppUiStore((s) => s.searchOpen);
  const setSearchOpen = useAppUiStore((s) => s.setSearchOpen);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const user = useAuthStore((s) => s.user);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 200);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(!searchOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [searchOpen, setSearchOpen]);

  const quickSearchQuery = useQuery({
    queryKey: ['quick-search', debouncedQuery],
    enabled: Boolean(user) && searchOpen && debouncedQuery.length >= 2,
    queryFn: async () => {
      const [tasksRes, roadmapsRes, notesRes] = await Promise.all([
        apiClient.listTasks({ search: debouncedQuery, limit: 5 }),
        apiClient.listRoadmaps(),
        apiClient.listNotes({ search: debouncedQuery, limit: 5 }),
      ]);
      const qLower = debouncedQuery.toLowerCase();
      const matchingRoadmaps = roadmapsRes.data
        .filter(
          (r) =>
            r.title.toLowerCase().includes(qLower) ||
            (r.description ?? '').toLowerCase().includes(qLower),
        )
        .slice(0, 5);
      return {
        tasks: tasksRes.data.items,
        roadmaps: matchingRoadmaps,
        notes: notesRes.data.items,
      };
    },
  });

  const meta =
    ROUTE_META[location.pathname] ??
    (location.pathname.startsWith('/folders/')
      ? {
          title: 'Folder Tasks',
          breadcrumbs: [
            { label: 'Workspace', to: '/dashboard' },
            { label: 'Folders', to: '/folders' },
            { label: 'Tasks' },
          ],
        }
      : location.pathname.startsWith('/tags/')
        ? {
            title: 'Tag Tasks',
            breadcrumbs: [
              { label: 'Workspace', to: '/dashboard' },
              { label: 'Tags', to: '/tags' },
              { label: 'Tasks' },
            ],
          }
        : location.pathname.startsWith('/roadmaps/')
          ? {
              title: 'Roadmap Detail',
              breadcrumbs: [
                { label: 'Workspace', to: '/dashboard' },
                { label: 'Learning Roadmaps', to: '/roadmaps' },
                { label: 'Detail' },
              ],
            }
          : location.pathname.startsWith('/notes/')
            ? {
                title: 'Notes',
                breadcrumbs: [
                  { label: 'Workspace', to: '/dashboard' },
                  { label: 'Notes', to: '/notes' },
                  { label: 'Editor' },
                ],
              }
            : {
                title: 'Personal Learning System',
                breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }],
              });

  const profileMenuItems: DropdownMenuItem[] = user
    ? [
        {
          id: 'settings',
          label: 'Settings',
          icon: <Settings className="h-3.5 w-3.5" />,
          onSelect: () => navigate('/settings'),
        },
        {
          id: 'logout',
          label: 'Sign out',
          icon: <LogOut className="h-3.5 w-3.5" />,
          danger: true,
          onSelect: () => void logoutAuthSession().then(() => navigate('/login')),
        },
      ]
    : [
        {
          id: 'login',
          label: 'Sign in',
          icon: <LogIn className="h-3.5 w-3.5" />,
          onSelect: () => navigate('/login'),
        },
        {
          id: 'settings',
          label: 'Settings',
          icon: <Settings className="h-3.5 w-3.5" />,
          onSelect: () => navigate('/settings'),
        },
      ];

  return (
    <>
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-zinc-200/80 bg-white/85 px-4 backdrop-blur-md sm:px-6 dark:border-zinc-800/80 dark:bg-zinc-950/85">
        <div className="flex min-w-0 items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation menu"
            className="md:hidden"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {meta.title}
            </h1>
            <div className="hidden sm:block">
              <Breadcrumbs items={meta.breadcrumbs} />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSearchOpen(true)}
            aria-label="Search workspace"
            className="hidden h-8 w-48 justify-start text-zinc-400 sm:inline-flex dark:text-zinc-500"
          >
            <Search className="h-3.5 w-3.5" />
            <span className="text-xs font-normal">Search...</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => setSearchOpen(true)}
            aria-label="Search"
            className="sm:hidden"
          >
            <Search className="h-4 w-4" />
          </Button>

          <Tooltip content={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </Tooltip>

          <DropdownMenu
            items={profileMenuItems}
            trigger={
              <Button variant="ghost" size="icon" aria-label="User profile menu">
                <UserIcon className="h-4 w-4" />
              </Button>
            }
          />
        </div>
      </header>

      <Dialog
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Quick Search"
        description="Search across your tasks, learning roadmaps, and notes."
      >
        <div className="space-y-3">
          <Input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Type at least 2 characters..."
            aria-label="Quick search input"
            leftIcon={<Search className="h-4 w-4" />}
          />

          {debouncedQuery.length >= 2 ? (
            quickSearchQuery.isLoading ? (
              <p className="py-2 text-xs text-zinc-500 dark:text-zinc-400">Searching...</p>
            ) : quickSearchQuery.isError ? (
              <p className="py-2 text-xs text-red-600 dark:text-red-400" role="alert">
                Failed to search workspace.
              </p>
            ) : (quickSearchQuery.data?.tasks.length ?? 0) === 0 &&
              (quickSearchQuery.data?.roadmaps.length ?? 0) === 0 &&
              (quickSearchQuery.data?.notes.length ?? 0) === 0 ? (
              <p className="py-2 text-xs text-zinc-500 dark:text-zinc-400">
                No matching tasks, roadmaps, or notes.
              </p>
            ) : (
              <div className="max-h-72 space-y-3 overflow-y-auto">
                {quickSearchQuery.data?.tasks.length ? (
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Tasks
                    </p>
                    <ul className="space-y-1">
                      {quickSearchQuery.data.tasks.map((t) => (
                        <li key={t.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate('/tasks');
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <CheckSquare className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                            <span className="truncate font-medium">{t.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {quickSearchQuery.data?.roadmaps.length ? (
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Roadmaps
                    </p>
                    <ul className="space-y-1">
                      {quickSearchQuery.data.roadmaps.map((r) => (
                        <li key={r.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/roadmaps/${r.id}`);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <MapIcon className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                            <span className="truncate font-medium">{r.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {quickSearchQuery.data?.notes.length ? (
                  <div>
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Notes
                    </p>
                    <ul className="space-y-1">
                      {quickSearchQuery.data.notes.map((n) => (
                        <li key={n.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              navigate(`/notes/${n.id}`);
                            }}
                            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            <FileText className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                            <span className="truncate font-medium">{n.title}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            )
          ) : null}
        </div>
      </Dialog>
    </>
  );
}
