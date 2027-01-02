import type { ListTasksQuery, TaskPriority, TaskStatus } from '@pls/shared-types';
import { useMemo } from 'react';
import { getVisibleCalendarRange } from '../../../utils/calendar-dates';
import { useRevisionsList } from '../../revisions/hooks/useRevisions';
import { useTasksList } from '../../tasks/hooks/useTasks';

export type MobileCalendarView = 'month' | 'week' | 'day';
export type CalendarItemTypeFilter = 'all' | 'tasks' | 'revisions';

export interface CalendarFilterState {
  status?: TaskStatus;
  priority?: TaskPriority;
  folderId?: string;
  tagId?: string;
}

export function useCalendarTasks(
  view: MobileCalendarView,
  anchorDateKey: string,
  timeZone: string,
  filters: CalendarFilterState,
  enabled = true,
) {
  const { startIso, endIso } = useMemo(
    () => getVisibleCalendarRange(view, anchorDateKey, timeZone),
    [view, anchorDateKey, timeZone],
  );

  const query: ListTasksQuery = useMemo(
    () => ({
      page: 1,
      limit: 100,
      dueAfter: startIso,
      dueBefore: endIso,
      sortBy: 'dueDate',
      sortOrder: 'asc',
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.priority ? { priority: filters.priority } : {}),
      ...(filters.folderId ? { folderId: filters.folderId } : {}),
      ...(filters.tagId ? { tagId: filters.tagId } : {}),
    }),
    [startIso, endIso, filters],
  );

  return useTasksList(query);
  // Note: enabled handled via itemTypeFilter in Calendar screen if desired,
  // keeping task cache warm across filter toggles.
  void enabled;
}

export function useCalendarRevisions(
  view: MobileCalendarView,
  anchorDateKey: string,
  timeZone: string,
) {
  const { startIso, endIso } = useMemo(
    () => getVisibleCalendarRange(view, anchorDateKey, timeZone),
    [view, anchorDateKey, timeZone],
  );

  const query = useMemo(
    () => ({
      page: 1,
      limit: 100,
      status: 'pending' as const,
      dueAfter: startIso,
      dueBefore: endIso,
      sortBy: 'scheduledDate' as const,
      sortOrder: 'asc' as const,
    }),
    [startIso, endIso],
  );

  return useRevisionsList(query);
}
