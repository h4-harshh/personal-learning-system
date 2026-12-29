import {
  ArrowUpDown,
  Calendar,
  CheckSquare,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Map,
  RotateCcw,
  Settings,
  Tag,
  type LucideIcon,
} from 'lucide-react';
import type { BreadcrumbItem } from '../ui';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Tasks', to: '/tasks', icon: CheckSquare },
  { label: 'Calendar', to: '/calendar', icon: Calendar },
  { label: 'Folders', to: '/folders', icon: FolderKanban },
  { label: 'Tags', to: '/tags', icon: Tag },
  { label: 'Learning Roadmaps', to: '/roadmaps', icon: Map },
  { label: 'Revisions', to: '/revisions', icon: RotateCcw },
  { label: 'Notes', to: '/notes', icon: FileText },
];

export const SECONDARY_NAV_ITEMS: NavItem[] = [
  { label: 'Import & Export', to: '/import-export', icon: ArrowUpDown },
  { label: 'Settings', to: '/settings', icon: Settings },
];

export interface RouteMeta {
  title: string;
  breadcrumbs: BreadcrumbItem[];
}

export const ROUTE_META: Record<string, RouteMeta> = {
  '/dashboard': {
    title: 'Dashboard',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Dashboard' }],
  },
  '/tasks': {
    title: 'My Tasks',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'My Tasks' }],
  },
  '/calendar': {
    title: 'Calendar',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Calendar' }],
  },
  '/folders': {
    title: 'Folders',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Folders' }],
  },
  '/tags': {
    title: 'Tags',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Tags' }],
  },
  '/roadmaps': {
    title: 'Learning Roadmaps',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Learning Roadmaps' }],
  },
  '/notes': {
    title: 'Notes',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Notes' }],
  },
  '/revisions': {
    title: 'Revisions',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Revisions' }],
  },
  '/settings': {
    title: 'Settings',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Settings' }],
  },
  '/import-export': {
    title: 'Import & Export',
    breadcrumbs: [{ label: 'Workspace', to: '/dashboard' }, { label: 'Import & Export' }],
  },
};
