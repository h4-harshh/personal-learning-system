import type { ListTasksQuery, TaskPriority, TaskStatus } from '@pls/shared-types';
import { useMemo } from 'react';
import { useTasksList } from '../../tasks/hooks/useTasks';
import {
  buildMonthGrid,
  buildWeekDays,
  getZonedDateRangeIso,
  getZonedDayRangeIso,
} from '../../../utils/calendar-dates';

export type MobileCalendarView = 'month' | 'week' | 'day';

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
) {
  const { startIso, endIso } = useMemo(() => {
    if (view === 'month') {
      const grid = buildMonthGrid(anchorDateKey);
      return getZonedDateRangeIso(grid[0]!.dateKey, grid[grid.length - 1]!.dateKey, timeZone);
    }
    if (view === 'week') {
      const week = buildWeekDays(anchorDateKey);
      return getZonedDateRangeIso(week[0]!.dateKey, week[6]!.dateKey, timeZone);
    }
    return getZonedDayRangeIso(anchorDateKey, timeZone);
  }, [view, anchorDateKey, timeZone]);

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
}
