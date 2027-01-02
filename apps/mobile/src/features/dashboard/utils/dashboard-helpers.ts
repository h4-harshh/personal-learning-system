import type { Revision } from '@pls/shared-types';
import {
  filterRevisionsByTab,
  type RevisionTab,
} from '../../revisions/utils/revision-helpers';

export function computeTaskCompletionRate(
  activeCount: number,
  completedCount: number,
): number {
  const totalTracked = Math.max(0, activeCount) + Math.max(0, completedCount);
  if (totalTracked <= 0) return 0;
  return Math.round((Math.max(0, completedCount) / totalTracked) * 100);
}

export interface DashboardRevisionSummary {
  dueTodayCount: number;
  overdueCount: number;
  upcomingCount: number;
  completedCount: number;
  actionableRevisions: Array<Revision & { isOverdue: boolean }>;
}

export function buildDashboardRevisionSummary(
  revisions: Revision[],
  timeZone = 'UTC',
  now = new Date(),
): DashboardRevisionSummary {
  const byTab = (tab: RevisionTab) => filterRevisionsByTab(revisions, tab, timeZone, now);
  const dueToday = byTab('today');
  const overdue = byTab('overdue');
  const upcoming = byTab('upcoming');
  const completed = byTab('completed');

  const actionableRevisions: Array<Revision & { isOverdue: boolean }> = [
    ...overdue.map((r) => ({ ...r, isOverdue: true })),
    ...dueToday.map((r) => ({ ...r, isOverdue: false })),
  ].slice(0, 5);

  return {
    dueTodayCount: dueToday.length,
    overdueCount: overdue.length,
    upcomingCount: upcoming.length,
    completedCount: completed.length,
    actionableRevisions,
  };
}
