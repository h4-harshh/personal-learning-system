import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { apiClient } from '../../../lib/api';
import { taskKeys, taskService } from '../../tasks/services/task.service';
import { getDayBoundaries } from '../../tasks/utils/date-boundaries';

export const dashboardKeys = {
  roadmaps: ['roadmaps', 'summary'] as const,
  recentNotes: ['notes', 'recent'] as const,
};

export function useDashboardData(timeZone: string) {
  const boundaries = useMemo(() => getDayBoundaries(timeZone), [timeZone]);

  const todayQuery = useQuery({
    queryKey: taskKeys.list({
      dueAfter: boundaries.startOfTodayIso,
      dueBefore: boundaries.endOfTodayIso,
      sortBy: 'priority',
      sortOrder: 'desc',
      limit: 10,
      page: 1,
    }),
    queryFn: () =>
      taskService.list({
        dueAfter: boundaries.startOfTodayIso,
        dueBefore: boundaries.endOfTodayIso,
        sortBy: 'priority',
        sortOrder: 'desc',
        limit: 10,
        page: 1,
      }),
  });

  const todoCountQuery = useQuery({
    queryKey: taskKeys.list({ status: 'todo', limit: 1, page: 1 }),
    queryFn: () => taskService.list({ status: 'todo', limit: 1, page: 1 }),
  });

  const inProgressCountQuery = useQuery({
    queryKey: taskKeys.list({ status: 'in_progress', limit: 1, page: 1 }),
    queryFn: () => taskService.list({ status: 'in_progress', limit: 1, page: 1 }),
  });

  const completedCountQuery = useQuery({
    queryKey: taskKeys.list({ status: 'completed', limit: 1, page: 1 }),
    queryFn: () => taskService.list({ status: 'completed', limit: 1, page: 1 }),
  });

  const overdueTodoQuery = useQuery({
    queryKey: taskKeys.list({
      status: 'todo',
      dueBefore: boundaries.startOfTodayIso,
      limit: 1,
      page: 1,
    }),
    queryFn: () =>
      taskService.list({
        status: 'todo',
        dueBefore: boundaries.startOfTodayIso,
        limit: 1,
        page: 1,
      }),
  });

  const overdueInProgressQuery = useQuery({
    queryKey: taskKeys.list({
      status: 'in_progress',
      dueBefore: boundaries.startOfTodayIso,
      limit: 1,
      page: 1,
    }),
    queryFn: () =>
      taskService.list({
        status: 'in_progress',
        dueBefore: boundaries.startOfTodayIso,
        limit: 1,
        page: 1,
      }),
  });

  const upcomingDeadlinesQuery = useQuery({
    queryKey: taskKeys.list({
      status: 'todo',
      dueAfter: boundaries.startOfTodayIso,
      sortBy: 'dueDate',
      sortOrder: 'asc',
      limit: 5,
      page: 1,
    }),
    queryFn: () =>
      taskService.list({
        status: 'todo',
        dueAfter: boundaries.startOfTodayIso,
        sortBy: 'dueDate',
        sortOrder: 'asc',
        limit: 5,
        page: 1,
      }),
  });

  const roadmapsQuery = useQuery({
    queryKey: dashboardKeys.roadmaps,
    queryFn: () => apiClient.listRoadmaps().then((res) => res.data),
  });

  const recentNotesQuery = useQuery({
    queryKey: dashboardKeys.recentNotes,
    queryFn: () => apiClient.listNotes({ limit: 5, page: 1 }).then((res) => res.data),
  });

  const pendingTotal =
    (todoCountQuery.data?.meta.total ?? 0) + (inProgressCountQuery.data?.meta.total ?? 0);
  const completedTotal = completedCountQuery.data?.meta.total ?? 0;
  const overdueTotal =
    (overdueTodoQuery.data?.meta.total ?? 0) + (overdueInProgressQuery.data?.meta.total ?? 0);
  const todayTotal = todayQuery.data?.meta.total ?? 0;

  const totalTracked = pendingTotal + completedTotal;
  const completionRate = totalTracked > 0 ? Math.round((completedTotal / totalTracked) * 100) : 0;

  return {
    boundaries,
    summary: {
      todayTotal,
      pendingTotal,
      completedTotal,
      overdueTotal,
      completionRate,
      isLoading:
        todayQuery.isLoading ||
        todoCountQuery.isLoading ||
        inProgressCountQuery.isLoading ||
        completedCountQuery.isLoading ||
        overdueTodoQuery.isLoading ||
        overdueInProgressQuery.isLoading,
    },
    todayQuery,
    upcomingDeadlinesQuery,
    roadmapsQuery,
    recentNotesQuery,
  };
}
