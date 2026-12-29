import type { Task, TaskPriority, TaskStatus } from '@pls/shared-types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { taskKeys, taskService } from '../../tasks/services/task.service';
import { getCalendarDateKey } from '../utils/calendar-dates';

export interface UseCalendarTasksParams {
  dueAfter: string;
  dueBefore: string;
  status?: TaskStatus | '';
  priority?: TaskPriority | '';
  folderId?: string;
  tagId?: string;
  timeZone: string;
}

const MAX_CALENDAR_PAGES = 5;

export function useCalendarTasks({
  dueAfter,
  dueBefore,
  status,
  priority,
  folderId,
  tagId,
  timeZone,
}: UseCalendarTasksParams) {
  const queryParams = {
    dueAfter,
    dueBefore,
    ...(status ? { status } : {}),
    ...(priority ? { priority } : {}),
    ...(folderId ? { folderId } : {}),
    ...(tagId ? { tagId } : {}),
  };

  const query = useQuery({
    queryKey: [...taskKeys.all, 'calendar', queryParams] as const,
    placeholderData: keepPreviousData,
    queryFn: async (): Promise<Task[]> => {
      const firstPage = await taskService.list({
        page: 1,
        limit: 100,
        sortBy: 'dueDate',
        sortOrder: 'asc',
        dueAfter,
        dueBefore,
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
        ...(folderId ? { folderId } : {}),
        ...(tagId ? { tagId } : {}),
      });

      const items = [...firstPage.items];
      const totalPages = Math.min(firstPage.meta.totalPages, MAX_CALENDAR_PAGES);

      if (totalPages > 1) {
        const remainingPages = await Promise.all(
          Array.from({ length: totalPages - 1 }, (_, idx) =>
            taskService.list({
              page: idx + 2,
              limit: 100,
              sortBy: 'dueDate',
              sortOrder: 'asc',
              dueAfter,
              dueBefore,
              ...(status ? { status } : {}),
              ...(priority ? { priority } : {}),
              ...(folderId ? { folderId } : {}),
              ...(tagId ? { tagId } : {}),
            }),
          ),
        );
        for (const page of remainingPages) {
          items.push(...page.items);
        }
      }

      return items;
    },
  });

  const tasksByDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const task of query.data ?? []) {
      if (!task.dueDate) continue;
      try {
        const key = getCalendarDateKey(task.dueDate, timeZone);
        const list = map.get(key);
        if (list) {
          list.push(task);
        } else {
          map.set(key, [task]);
        }
      } catch {
        // Ignore malformed dates
      }
    }
    return map;
  }, [query.data, timeZone]);

  return {
    ...query,
    tasks: query.data ?? [],
    tasksByDate,
  };
}
