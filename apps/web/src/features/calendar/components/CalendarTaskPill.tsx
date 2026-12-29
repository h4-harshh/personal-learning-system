import type { Task, TaskPriority } from '@pls/shared-types';
import { Repeat } from 'lucide-react';
import { cn } from '../../../components/ui';
import { formatTaskTimeOnly, isTaskOverdue } from '../utils/calendar-dates';

const PRIORITY_DOT_CLASS: Record<TaskPriority, string> = {
  urgent: 'bg-rose-500',
  high: 'bg-amber-500',
  medium: 'bg-indigo-500',
  low: 'bg-zinc-400',
};

export interface CalendarTaskPillProps {
  task: Task;
  timeZone: string;
  nowIso: string;
  isRescheduling?: boolean;
  showTime?: boolean;
  onSelect: (task: Task) => void;
  onDragStart: (task: Task, e: React.DragEvent<HTMLButtonElement>) => void;
  onDragEnd: () => void;
}

export function CalendarTaskPill({
  task,
  timeZone,
  nowIso,
  isRescheduling = false,
  showTime = false,
  onSelect,
  onDragStart,
  onDragEnd,
}: CalendarTaskPillProps) {
  const completed = task.status === 'completed';
  const overdue = isTaskOverdue(task, nowIso);
  const timeLabel = showTime ? formatTaskTimeOnly(task.dueDate, timeZone) : '';

  return (
    <button
      type="button"
      draggable={!isRescheduling}
      onDragStart={(e) => onDragStart(task, e)}
      onDragEnd={onDragEnd}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(task);
      }}
      data-testid={`calendar-task-${task.id}`}
      className={cn(
        'group flex w-full items-center gap-1.5 rounded-md border px-1.5 py-1 text-left text-[11px] transition-colors cursor-pointer',
        completed
          ? 'border-zinc-200/70 bg-zinc-50 text-zinc-400 line-through dark:border-zinc-800/70 dark:bg-zinc-900/40 dark:text-zinc-500'
          : overdue
            ? 'border-rose-200 bg-rose-50/80 text-rose-900 hover:border-rose-300 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200'
            : 'border-zinc-200/80 bg-white text-zinc-800 hover:border-indigo-300 hover:bg-indigo-50/40 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:border-indigo-500/40 dark:hover:bg-indigo-500/10',
        isRescheduling && 'opacity-50',
      )}
      title={`${task.title}${timeLabel ? ` (${timeLabel})` : ''}`}
    >
      <span
        className={cn('h-1.5 w-1.5 shrink-0 rounded-full', PRIORITY_DOT_CLASS[task.priority])}
        aria-hidden="true"
      />
      <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
      {task.recurrence ? (
        <Repeat className="h-2.5 w-2.5 shrink-0 text-zinc-400 dark:text-zinc-500" aria-label="Recurring task" />
      ) : null}
      {timeLabel ? (
        <span className="shrink-0 text-[10px] text-zinc-400 dark:text-zinc-500">{timeLabel}</span>
      ) : null}
    </button>
  );
}
