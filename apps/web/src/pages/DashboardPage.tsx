import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { Task } from '@pls/shared-types';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  FileText,
  ListTodo,
  Map as MapIcon,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  cn,
} from '../components/ui';
import { useDashboardData } from '../features/dashboard/hooks/useDashboardData';
import {
  useCompleteRevision,
  useRevisionsList,
} from '../features/revisions/hooks/useRevisions';
import { useRoadmapsNodeTrees } from '../features/roadmaps/hooks/useRoadmaps';
import { calculateRoadmapProgress } from '../features/roadmaps/utils/roadmap-helpers';
import { PriorityBadge } from '../features/tasks/components/TaskBadge';
import { useUpdateTask } from '../features/tasks/hooks/useTasks';
import { formatTaskDueDate } from '../features/tasks/utils/date-boundaries';
import { getErrorMessage } from '../lib/error';
import { useAuthStore } from '../store/auth';

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  const timeZone =
    user?.preferences.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const {
    boundaries,
    summary,
    todayQuery,
    upcomingDeadlinesQuery,
    roadmapsQuery,
    recentNotesQuery,
  } = useDashboardData(timeZone);

  const updateTask = useUpdateTask();
  const roadmaps = roadmapsQuery.data ?? [];
  const roadmapTrees = useRoadmapsNodeTrees(roadmaps.slice(0, 4).map((r) => r.id));

  const endOfYesterdayIso = new Date(
    new Date(boundaries.startOfTodayIso).getTime() - 1,
  ).toISOString();
  const revisionsTodayQuery = useRevisionsList({
    page: 1,
    limit: 5,
    status: 'pending',
    dueAfter: boundaries.startOfTodayIso,
    dueBefore: boundaries.endOfTodayIso,
  });
  const revisionsOverdueQuery = useRevisionsList({
    page: 1,
    limit: 5,
    status: 'pending',
    dueBefore: endOfYesterdayIso,
  });
  const revisionsUpcomingQuery = useRevisionsList({
    page: 1,
    limit: 1,
    status: 'pending',
    dueAfter: boundaries.startOfTomorrowIso,
  });
  const revisionsCompletedQuery = useRevisionsList({
    page: 1,
    limit: 1,
    status: 'completed',
  });
  const completeRevision = useCompleteRevision();

  function handleQuickToggle(task: Task) {
    const nextStatus = task.status === 'completed' ? 'todo' : 'completed';
    void updateTask.mutateAsync({ id: task.id, input: { status: nextStatus } });
  }

  return (
    <PageContainer
      title={user ? `Welcome back, ${user.name}` : 'Dashboard'}
      description={`${boundaries.dateLabel} — ${summary.pendingTotal} pending, ${summary.completedTotal} completed (${summary.completionRate}% completion rate).`}
      actions={
        <Link
          to="/tasks"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
        >
          <span>View all tasks</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      }
    >
      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Today&apos;s Tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                {summary.isLoading ? '—' : summary.todayTotal}
              </span>
              <ListTodo className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Pending Tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                {summary.isLoading ? '—' : summary.pendingTotal}
              </span>
              <CalendarClock className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Completed Tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                {summary.isLoading ? '—' : summary.completedTotal}
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Overdue Tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                {summary.isLoading ? '—' : summary.overdueTotal}
              </span>
              <AlertTriangle
                className={cn(
                  'h-4 w-4',
                  summary.overdueTotal > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-zinc-400',
                )}
                aria-hidden="true"
              />
            </div>
          </CardHeader>
        </Card>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Today's Tasks */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Today&apos;s Tasks</CardTitle>
              <CardDescription>Tasks due today ({timeZone})</CardDescription>
            </div>
            <Link
              to="/tasks"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Manage
            </Link>
          </CardHeader>
          <CardContent>
            {todayQuery.isLoading ? (
              <LoadingState label="Loading today's tasks..." className="py-6" />
            ) : todayQuery.isError ? (
              <ErrorState
                message={getErrorMessage(todayQuery.error)}
                onRetry={() => void todayQuery.refetch()}
              />
            ) : (todayQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                title="Nothing due today"
                description="You have no tasks due today. Enjoy the clear schedule or add a task."
                className="py-6"
              />
            ) : (
              <ul className="space-y-2">
                {todayQuery.data?.items.map((task) => {
                  const done = task.status === 'completed';
                  return (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/70 px-3 py-2 dark:border-zinc-800/70"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleQuickToggle(task)}
                          aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer',
                            done
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-zinc-300 dark:border-zinc-700',
                          )}
                        >
                          {done ? <Check className="h-3 w-3" /> : null}
                        </button>
                        <span
                          className={cn(
                            'truncate text-xs font-medium',
                            done ? 'text-zinc-400 line-through' : 'text-zinc-900 dark:text-zinc-100',
                          )}
                        >
                          {task.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <PriorityBadge priority={task.priority} />
                        {task.dueDate ? (
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {formatTaskDueDate(task.dueDate, timeZone)}
                          </span>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Deadlines */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Upcoming Deadlines</CardTitle>
              <CardDescription>Next incomplete tasks ordered by due date</CardDescription>
            </div>
            <Link
              to="/calendar"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              View calendar
            </Link>
          </CardHeader>
          <CardContent>
            {upcomingDeadlinesQuery.isLoading ? (
              <LoadingState label="Loading upcoming deadlines..." className="py-6" />
            ) : upcomingDeadlinesQuery.isError ? (
              <ErrorState
                message={getErrorMessage(upcomingDeadlinesQuery.error)}
                onRetry={() => void upcomingDeadlinesQuery.refetch()}
              />
            ) : (upcomingDeadlinesQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                title="No upcoming deadlines"
                description="Incomplete tasks with future due dates will appear here."
                className="py-6"
              />
            ) : (
              <ul className="space-y-2">
                {upcomingDeadlinesQuery.data?.items.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/70 px-3 py-2 dark:border-zinc-800/70"
                  >
                    <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                      {task.title}
                    </span>
                    <div className="flex shrink-0 items-center gap-2">
                      <PriorityBadge priority={task.priority} />
                      <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatTaskDueDate(task.dueDate, timeZone)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Learning Progress */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MapIcon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span>Learning Progress</span>
              </CardTitle>
              <CardDescription>Active and completed learning roadmaps</CardDescription>
            </div>
            <Link
              to="/roadmaps"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Roadmaps
            </Link>
          </CardHeader>
          <CardContent>
            {roadmapsQuery.isLoading ? (
              <LoadingState label="Loading roadmaps..." className="py-6" />
            ) : roadmapsQuery.isError ? (
              <ErrorState
                message={getErrorMessage(roadmapsQuery.error)}
                onRetry={() => void roadmapsQuery.refetch()}
              />
            ) : (roadmapsQuery.data?.length ?? 0) === 0 ? (
              <EmptyState
                title="No roadmaps yet"
                description="Roadmap creation and topic progress tracking will be integrated in the Roadmaps milestone."
                className="py-6"
              />
            ) : (
              <ul className="space-y-2">
                {roadmaps.slice(0, 4).map((roadmap, idx) => {
                  const tree = roadmapTrees[idx]?.data;
                  const stats = tree ? calculateRoadmapProgress(tree) : null;
                  return (
                    <li key={roadmap.id}>
                      <Link
                        to={`/roadmaps/${roadmap.id}`}
                        className="block space-y-1.5 rounded-lg border border-zinc-200/70 px-3 py-2 text-xs transition-colors hover:border-zinc-300 dark:border-zinc-800/70 dark:hover:border-zinc-700"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                            {roadmap.title}
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {stats ? (
                              <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                {stats.completed}/{stats.total} ({stats.percentage}%)
                              </span>
                            ) : null}
                            <Badge variant={roadmap.status === 'completed' ? 'success' : 'secondary'}>
                              {roadmap.status}
                            </Badge>
                          </div>
                        </div>
                        {stats ? (
                          <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                            <div
                              className="h-full rounded-full bg-indigo-600 dark:bg-indigo-500"
                              style={{ width: `${stats.percentage}%` }}
                            />
                          </div>
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Recent Notes */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
                <span>Recent Notes</span>
              </CardTitle>
              <CardDescription>Latest Markdown notes linked to tasks or topics</CardDescription>
            </div>
            <Link
              to="/notes"
              className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              View all notes
            </Link>
          </CardHeader>
          <CardContent>
            {recentNotesQuery.isLoading ? (
              <LoadingState label="Loading recent notes..." className="py-6" />
            ) : recentNotesQuery.isError ? (
              <ErrorState
                message={getErrorMessage(recentNotesQuery.error)}
                onRetry={() => void recentNotesQuery.refetch()}
              />
            ) : (recentNotesQuery.data?.items.length ?? 0) === 0 ? (
              <EmptyState
                title="No notes yet"
                description="Markdown notes linked to tasks or roadmap topics will appear here."
                className="py-6"
              />
            ) : (
              <ul className="space-y-2">
                {recentNotesQuery.data?.items.map((note) => (
                  <li key={note.id}>
                    <Link
                      to={`/notes/${note.id}`}
                      className="flex items-center justify-between rounded-lg border border-zinc-200/70 px-3 py-2 text-xs transition-colors hover:border-zinc-300 dark:border-zinc-800/70 dark:hover:border-zinc-700"
                    >
                      <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                        {note.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatTaskDueDate(note.updatedAt, timeZone)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Revision Reminders */}
      <Card className="mt-6">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4 text-violet-600 dark:text-violet-400" aria-hidden="true" />
              <span>Revision Reminders</span>
            </CardTitle>
            <CardDescription>
              Spaced-repetition reviews due today, overdue, and upcoming
            </CardDescription>
          </div>
          <Link
            to="/revisions"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
          >
            View all revisions
          </Link>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-zinc-200/70 p-2.5 dark:border-zinc-800/70">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Due Today</p>
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {revisionsTodayQuery.data?.meta.total ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200/70 p-2.5 dark:border-zinc-800/70">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Overdue</p>
              <p className="text-lg font-semibold text-rose-600 dark:text-rose-400">
                {revisionsOverdueQuery.data?.meta.total ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200/70 p-2.5 dark:border-zinc-800/70">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Upcoming</p>
              <p className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {revisionsUpcomingQuery.data?.meta.total ?? 0}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-200/70 p-2.5 dark:border-zinc-800/70">
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Completed</p>
              <p className="text-lg font-semibold text-emerald-600 dark:text-emerald-400">
                {revisionsCompletedQuery.data?.meta.total ?? 0}
              </p>
            </div>
          </div>

          {revisionsTodayQuery.isLoading || revisionsOverdueQuery.isLoading ? (
            <LoadingState label="Loading revisions..." className="py-4" />
          ) : revisionsTodayQuery.isError || revisionsOverdueQuery.isError ? (
            <ErrorState
              message={getErrorMessage(
                revisionsTodayQuery.error ?? revisionsOverdueQuery.error,
                'Failed to load revisions',
              )}
              onRetry={() => {
                void revisionsTodayQuery.refetch();
                void revisionsOverdueQuery.refetch();
              }}
            />
          ) : (revisionsOverdueQuery.data?.items.length ?? 0) === 0 &&
            (revisionsTodayQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title="No revisions due today"
              description="Schedule spaced-repetition reviews from any task, roadmap topic, or the Revisions page."
              className="py-4"
            />
          ) : (
            <ul className="space-y-2">
              {[
                ...(revisionsOverdueQuery.data?.items ?? []).map((r) => ({ ...r, overdue: true })),
                ...(revisionsTodayQuery.data?.items ?? []).map((r) => ({ ...r, overdue: false })),
              ]
                .slice(0, 5)
                .map((rev) => (
                  <li
                    key={rev.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200/70 px-3 py-2 text-xs dark:border-zinc-800/70"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-zinc-900 dark:text-zinc-100">
                          {rev.sourceTitle}
                        </span>
                        <Badge variant="default">
                          Rev {rev.revisionNumber}/
                          {rev.intervalsSnapshot?.length ||
                            DEFAULT_REVISION_SCHEDULE_INTERVALS.length}
                        </Badge>
                        {rev.overdue ? <Badge variant="danger">Overdue</Badge> : null}
                      </div>
                      <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {formatTaskDueDate(rev.scheduledDate, timeZone)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void completeRevision.mutateAsync(rev.id)}
                      disabled={completeRevision.isPending}
                      className="shrink-0 rounded-md bg-indigo-50 px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 cursor-pointer"
                    >
                      Complete
                    </button>
                  </li>
                ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </PageContainer>
  );
}
