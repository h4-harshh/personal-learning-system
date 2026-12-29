import type { Folder, Revision, Tag, Task } from '@pls/shared-types';
import { Calendar as CalendarIcon, CheckCircle2, Circle, Clock, Plus, Repeat, RotateCcw } from 'lucide-react';
import { Badge, Button, EmptyState, cn } from '../../../components/ui';
import {
  formatDayTitle,
  formatTaskTimeOnly,
  isTaskOverdue,
} from '../utils/calendar-dates';

const STATUS_BADGE: Record<
  Task['status'],
  { label: string; variant: 'secondary' | 'default' | 'success' | 'danger' }
> = {
  todo: { label: 'To Do', variant: 'secondary' },
  in_progress: { label: 'In Progress', variant: 'default' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'danger' },
};

const PRIORITY_BADGE: Record<
  Task['priority'],
  { label: string; variant: 'secondary' | 'default' | 'warning' | 'danger' }
> = {
  low: { label: 'Low', variant: 'secondary' },
  medium: { label: 'Medium', variant: 'default' },
  high: { label: 'High', variant: 'warning' },
  urgent: { label: 'Urgent', variant: 'danger' },
};

export interface DayViewProps {
  dateKey: string;
  todayKey: string;
  timeZone: string;
  nowIso: string;
  tasks: Task[];
  revisions?: Revision[];
  folders: Folder[];
  tags: Tag[];
  onCreateForDate: (dateKey: string) => void;
  onSelectTask: (task: Task) => void;
  onSelectRevision?: (revision: Revision) => void;
  onToggleComplete: (task: Task) => void;
}

export function DayView({
  dateKey,
  todayKey,
  timeZone,
  nowIso,
  tasks,
  revisions = [],
  folders,
  tags,
  onCreateForDate,
  onSelectTask,
  onSelectRevision,
  onToggleComplete,
}: DayViewProps) {
  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const tagMap = new Map(tags.map((t) => [t.id, t]));
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const overdueCount = tasks.filter((t) => isTaskOverdue(t, nowIso)).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/70 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h4 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              {formatDayTitle(dateKey)}
            </h4>
            {dateKey === todayKey ? <Badge variant="default">Today</Badge> : null}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <span>{tasks.length} scheduled</span>
            <span>•</span>
            <span>{completedCount} completed</span>
            {overdueCount > 0 ? (
              <>
                <span>•</span>
                <span className="font-medium text-rose-600 dark:text-rose-400">
                  {overdueCount} overdue
                </span>
              </>
            ) : null}
          </div>
        </div>

        <Button size="sm" onClick={() => onCreateForDate(dateKey)}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Add Task for Day</span>
        </Button>
      </div>

      {revisions.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-violet-600 dark:text-violet-400">
            Scheduled Revisions ({revisions.length})
          </p>
          {revisions.map((rev) => (
            <button
              key={rev.id}
              type="button"
              onClick={() => onSelectRevision?.(rev)}
              data-testid={`calendar-revision-${rev.id}`}
              className="flex w-full items-center justify-between gap-3 rounded-xl border border-violet-200 bg-violet-50/60 p-3 text-left transition-colors hover:border-violet-300 dark:border-violet-500/30 dark:bg-violet-500/10 dark:hover:border-violet-400/50 cursor-pointer"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <RotateCcw className="h-4 w-4 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {rev.sourceTitle}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Revision {rev.revisionNumber} of 5 • {formatTaskTimeOnly(rev.scheduledDate, timeZone)}
                  </p>
                </div>
              </div>
              <Badge variant="default">Review</Badge>
            </button>
          ))}
        </div>
      ) : null}

      {tasks.length === 0 && revisions.length === 0 ? (
        <EmptyState
          icon={<CalendarIcon className="h-5 w-5" aria-hidden="true" />}
          title="No tasks scheduled for this day"
          description="Click below to schedule a task on this date."
          action={
            <Button size="sm" onClick={() => onCreateForDate(dateKey)}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Schedule Task</span>
            </Button>
          }
        />
      ) : (
        <div className="space-y-2">
          {tasks.map((task) => {
            const completed = task.status === 'completed';
            const overdue = isTaskOverdue(task, nowIso);
            const statusMeta = STATUS_BADGE[task.status];
            const priorityMeta = PRIORITY_BADGE[task.priority];
            const timeLabel = formatTaskTimeOnly(task.dueDate, timeZone);

            return (
              <div
                key={task.id}
                className={cn(
                  'flex flex-col gap-2 rounded-xl border bg-white p-3.5 transition-colors dark:bg-zinc-900/70 sm:flex-row sm:items-center sm:justify-between',
                  overdue
                    ? 'border-rose-200 dark:border-rose-500/30'
                    : 'border-zinc-200/80 dark:border-zinc-800/80',
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleComplete(task)}
                    aria-label={
                      completed ? `Reopen "${task.title}"` : `Complete "${task.title}"`
                    }
                    className="mt-0.5 shrink-0 text-zinc-400 hover:text-indigo-600 dark:text-zinc-500 dark:hover:text-indigo-400 cursor-pointer"
                  >
                    {completed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectTask(task)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <p
                      className={cn(
                        'truncate text-sm font-medium',
                        completed
                          ? 'text-zinc-400 line-through dark:text-zinc-500'
                          : 'text-zinc-900 dark:text-zinc-100',
                      )}
                    >
                      {task.title}
                    </p>
                    {task.description ? (
                      <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                        {task.description}
                      </p>
                    ) : null}
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      <Badge variant={priorityMeta.variant}>{priorityMeta.label}</Badge>
                      {overdue ? <Badge variant="danger">Overdue</Badge> : null}
                      {task.recurrence ? (
                        <Badge variant="outline" className="text-[10px]">
                          <Repeat className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Repeats {task.recurrence.frequency}</span>
                        </Badge>
                      ) : null}
                      {task.startDate ? (
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Starts {formatTaskTimeOnly(task.startDate, timeZone)}
                        </span>
                      ) : null}
                      {timeLabel ? (
                        <span className="inline-flex items-center gap-1 text-xs text-zinc-500 dark:text-zinc-400">
                          <Clock className="h-3 w-3" />
                          <span>{timeLabel}</span>
                        </span>
                      ) : null}
                      {task.folderIds.map((fid) => (
                        <Badge key={fid} variant="outline" className="text-[10px]">
                          {folderMap.get(fid)?.name ?? 'Folder'}
                        </Badge>
                      ))}
                      {task.tagIds.map((tid) => (
                        <Badge key={tid} variant="outline" className="text-[10px]">
                          #{tagMap.get(tid)?.name ?? 'tag'}
                        </Badge>
                      ))}
                    </div>
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
                  <Button size="sm" variant="outline" onClick={() => onSelectTask(task)}>
                    Open
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
