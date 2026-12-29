import type { Revision, Task } from '@pls/shared-types';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge, cn } from '../../../components/ui';
import { formatShortDayLabel } from '../utils/calendar-dates';
import { CalendarRevisionPill } from './CalendarRevisionPill';
import { CalendarTaskPill } from './CalendarTaskPill';

export interface WeekViewProps {
  weekDays: string[];
  todayKey: string;
  timeZone: string;
  nowIso: string;
  tasksByDate: Map<string, Task[]>;
  revisionsByDate?: Map<string, Revision[]>;
  reschedulingTaskId: string | null;
  onOpenDayView: (dateKey: string) => void;
  onCreateForDate: (dateKey: string) => void;
  onSelectTask: (task: Task) => void;
  onSelectRevision?: (revision: Revision) => void;
  onDragStartTask: (task: Task, e: React.DragEvent<HTMLButtonElement>) => void;
  onDragEndTask: () => void;
  onDropOnDate: (dateKey: string, e: React.DragEvent<HTMLElement>) => void;
}

export function WeekView({
  weekDays,
  todayKey,
  timeZone,
  nowIso,
  tasksByDate,
  revisionsByDate = new Map<string, Revision[]>(),
  reschedulingTaskId,
  onOpenDayView,
  onCreateForDate,
  onSelectTask,
  onSelectRevision,
  onDragStartTask,
  onDragEndTask,
  onDropOnDate,
}: WeekViewProps) {
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-7">
      {weekDays.map((dateKey) => {
        const { weekday, dayNum, monthShort } = formatShortDayLabel(dateKey);
        const isToday = dateKey === todayKey;
        const dayTasks = tasksByDate.get(dateKey) ?? [];
        const dayRevisions = revisionsByDate.get(dateKey) ?? [];
        const completedCount = dayTasks.filter((t) => t.status === 'completed').length;
        const totalMinutes = dayTasks.reduce(
          (sum, t) => sum + (t.estimatedDurationMinutes ?? 0),
          0,
        );
        const isDropTarget = dragOverKey === dateKey;

        return (
          <div
            key={dateKey}
            data-testid={`calendar-week-day-${dateKey}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (dragOverKey !== dateKey) setDragOverKey(dateKey);
            }}
            onDragLeave={() => {
              if (dragOverKey === dateKey) setDragOverKey(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverKey(null);
              onDropOnDate(dateKey, e);
            }}
            className={cn(
              'flex min-h-[160px] flex-col rounded-xl border border-zinc-200/80 bg-white p-3 transition-colors dark:border-zinc-800/80 dark:bg-zinc-900/70 md:min-h-[340px]',
              isToday && 'border-indigo-300 bg-indigo-50/30 dark:border-indigo-500/40 dark:bg-indigo-500/10',
              isDropTarget && 'ring-2 ring-indigo-500 bg-indigo-50/60 dark:bg-indigo-500/20',
            )}
          >
            <div className="mb-2 flex items-start justify-between gap-1 border-b border-zinc-100 pb-2 dark:border-zinc-800/80">
              <button
                type="button"
                onClick={() => onOpenDayView(dateKey)}
                className="text-left cursor-pointer"
              >
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                  {weekday}
                </p>
                <p
                  className={cn(
                    'text-sm font-semibold',
                    isToday
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-zinc-900 dark:text-zinc-100',
                  )}
                >
                  {monthShort} {dayNum}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onCreateForDate(dateKey)}
                aria-label={`Add task on ${dateKey}`}
                className="inline-flex h-6 w-6 items-center justify-center rounded-md text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Workload summary */}
            <div className="mb-2 flex flex-wrap items-center gap-1">
              <Badge variant="secondary" className="text-[10px]">
                {dayTasks.length} {dayTasks.length === 1 ? 'task' : 'tasks'}
              </Badge>
              {completedCount > 0 ? (
                <Badge variant="success" className="text-[10px]">
                  {completedCount} done
                </Badge>
              ) : null}
              {totalMinutes > 0 ? (
                <Badge variant="outline" className="text-[10px]">
                  {totalMinutes}m
                </Badge>
              ) : null}
            </div>

            {/* Task & revision list */}
            {dayTasks.length === 0 && dayRevisions.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-4 text-center">
                <span className="text-xs text-zinc-400 dark:text-zinc-500">No tasks</span>
              </div>
            ) : (
              <div className="flex-1 space-y-1.5">
                {dayRevisions.map((rev) => (
                  <CalendarRevisionPill
                    key={rev.id}
                    revision={rev}
                    timeZone={timeZone}
                    nowIso={nowIso}
                    showTime
                    onSelect={(r) => onSelectRevision?.(r)}
                  />
                ))}
                {dayTasks.map((task) => (
                  <CalendarTaskPill
                    key={task.id}
                    task={task}
                    timeZone={timeZone}
                    nowIso={nowIso}
                    showTime
                    isRescheduling={reschedulingTaskId === task.id}
                    onSelect={onSelectTask}
                    onDragStart={onDragStartTask}
                    onDragEnd={onDragEndTask}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
