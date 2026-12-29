import { APP_CONFIG } from '@pls/config';
import { BookOpen, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useEffect } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAppUiStore } from '../../store/app-ui';
import { useAuthStore } from '../../store/auth';
import { Button, Tooltip, cn } from '../ui';
import { PRIMARY_NAV_ITEMS, SECONDARY_NAV_ITEMS, type NavItem } from './nav-config';

function SidebarNavItem({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = item.icon;
  const link = (
    <NavLink
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
          collapsed ? 'justify-center px-2' : '',
          isActive
            ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
            : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100',
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      {!collapsed ? <span className="truncate">{item.label}</span> : null}
    </NavLink>
  );

  if (collapsed) {
    return (
      <Tooltip content={item.label} className="w-full justify-center">
        {link}
      </Tooltip>
    );
  }

  return link;
}

function SidebarContent({
  collapsed,
  onNavigate,
  mobileCloseButton,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
  mobileCloseButton?: boolean;
}) {
  const toggleSidebarCollapsed = useAppUiStore((s) => s.toggleSidebarCollapsed);
  const user = useAuthStore((s) => s.user);

  return (
    <div className="flex h-full flex-col bg-white dark:bg-zinc-950">
      <div
        className={cn(
          'flex h-14 items-center border-b border-zinc-200/80 px-3 dark:border-zinc-800/80',
          collapsed ? 'justify-center' : 'justify-between',
        )}
      >
        <Link
          to="/dashboard"
          onClick={onNavigate}
          className="flex items-center gap-2.5 text-zinc-900 dark:text-zinc-100"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white dark:bg-indigo-500">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          </span>
          {!collapsed ? (
            <div className="leading-tight">
              <p className="text-sm font-semibold tracking-tight">{APP_CONFIG.shortName}</p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Learning System</p>
            </div>
          ) : null}
        </Link>

        {mobileCloseButton ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="h-8 w-8"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : !collapsed ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebarCollapsed}
            aria-label="Collapse sidebar"
            className="h-8 w-8"
          >
            <PanelLeftClose className="h-4 w-4" />
          </Button>
        ) : null}
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-2.5 py-3">
        {collapsed && !mobileCloseButton ? (
          <div className="mb-2 flex justify-center">
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleSidebarCollapsed}
              aria-label="Expand sidebar"
              className="h-8 w-8"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </Button>
          </div>
        ) : null}

        {PRIMARY_NAV_ITEMS.map((item) => (
          <SidebarNavItem
            key={item.to}
            item={item}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}

        <div className="my-3 border-t border-zinc-200/80 dark:border-zinc-800/80" />

        {SECONDARY_NAV_ITEMS.map((item) => (
          <SidebarNavItem
            key={item.to}
            item={item}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </nav>

      <div className="border-t border-zinc-200/80 p-3 dark:border-zinc-800/80">
        {user ? (
          <div className={cn('flex items-center gap-2.5', collapsed ? 'justify-center' : '')}>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
              {user.name.slice(0, 2).toUpperCase()}
            </span>
            {!collapsed ? (
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {user.email}
                </p>
              </div>
            ) : null}
          </div>
        ) : (
          <Link
            to="/login"
            onClick={onNavigate}
            className={cn(
              'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100',
              collapsed ? 'justify-center' : '',
            )}
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
              ?
            </span>
            {!collapsed ? <span>Sign in to sync</span> : null}
          </Link>
        )}
      </div>
    </div>
  );
}

export function Sidebar() {
  const sidebarCollapsed = useAppUiStore((s) => s.sidebarCollapsed);
  const mobileNavOpen = useAppUiStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useAppUiStore((s) => s.setMobileNavOpen);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen, setMobileNavOpen]);

  return (
    <>
      <aside
        className={cn(
          'hidden shrink-0 border-r border-zinc-200/80 transition-[width] duration-200 md:block dark:border-zinc-800/80',
          sidebarCollapsed ? 'w-16' : 'w-60',
        )}
      >
        <SidebarContent collapsed={sidebarCollapsed} />
      </aside>

      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-zinc-950/50 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-zinc-200 dark:border-zinc-800">
            <SidebarContent
              collapsed={false}
              mobileCloseButton
              onNavigate={() => setMobileNavOpen(false)}
            />
          </aside>
        </div>
      ) : null}
    </>
  );
}
