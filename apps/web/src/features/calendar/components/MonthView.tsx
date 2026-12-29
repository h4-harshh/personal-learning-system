import type { Revision, Task } from '@pls/shared-types';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, cn } from '../../../components/ui';
import { formatDayTitle, formatShortDayLabel, parseDateKey } from '../utils/calendar-dates';
import { CalendarRevisionPill } from './CalendarRevisionPill';
import { CalendarTaskPill } from './CalendarTaskPill';

const WEEKDAY_HEADERS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MAX_VISIBLE_MONTH_TASKS = 3;

export interface MonthViewProps {
  year: number;
  month: number;
  gridDays: string[];
  todayKey: string;
  selectedDateKey: string;
  timeZone: string;
  nowIso: string;
  tasksByDate: Map<string, Task[]>;
  revisionsByDate?: Map<string, Revision[]>;
  reschedulingTaskId: string | null;
  onSelectDate: (dateKey: string) => void;
  onOpenDayView: (dateKey: string) => void;
  onCreateForDate: (dateKey: string) => void;
  onSelectTask: (task: Task) => void;
  onSelectRevision?: (revision: Revision) => void;
  onDragStartTask: (task: Task, e: React.DragEvent<HTMLButtonElement>) => void;
  onDragEndTask: () => void;
  onDropOnDate: (dateKey: string, e: React.DragEvent<HTMLElement>) => void;
}

export function MonthView({
  year,
  month,
  gridDays,
  todayKey,
  selectedDateKey,
  timeZone,
  nowIso,
  tasksByDate,
  revisionsByDate = new Map<string, Revision[]>(),
  reschedulingTaskId,
  onSelectDate,
  onOpenDayView,
  onCreateForDate,
  onSelectTask,
  onSelectRevision,
  onDragStartTask,
  onDragEndTask,
  onDropOnDate,
}: MonthViewProps) {
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const selectedDayTasks = tasksByDate.get(selectedDateKey) ?? [];
  const selectedDayRevisions = revisionsByDate.get(selectedDateKey) ?? [];

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-zinc-900/70">
        {/* Weekday header */}
        <div className="grid grid-cols-7 border-b border-zinc-200/80 bg-zinc-50/80 dark:border-zinc-800/80 dark:bg-zinc-900">
          {WEEKDAY_HEADERS.map((day) => (
            <div
              key={day}
              className="px-2 py-2 text-center text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Calendar grid */}
        <div className="grid grid-cols-7 divide-x divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
          {gridDays.map((dateKey) => {
            const parsed = parseDateKey(dateKey);
            const inCurrentMonth = parsed.year === year && parsed.month === month;
            const isToday = dateKey === todayKey;
            const isSelected = dateKey === selectedDateKey;
            const dayTasks = tasksByDate.get(dateKey) ?? [];
            const dayRevisions = revisionsByDate.get(dateKey) ?? [];
            const visibleRevisions = dayRevisions.slice(0, 2);
            const taskSlots = Math.max(0, MAX_VISIBLE_MONTH_TASKS - visibleRevisions.length);
            const visibleTasks = dayTasks.slice(0, taskSlots);
            const hiddenCount = Math.max(
              0,
              dayTasks.length - visibleTasks.length + (dayRevisions.length - visibleRevisions.length),
            );
            const isDropTarget = dragOverKey === dateKey;

            return (
              <div
                key={dateKey}
                data-testid={`calendar-day-${dateKey}`}
                data-today={isToday ? 'true' : undefined}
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
                onClick={() => {
                  onSelectDate(dateKey);
                }}
                className={cn(
                  'group relative flex min-h-[58px] flex-col p-1.5 transition-colors md:min-h-[124px] md:p-2',
                  !inCurrentMonth && 'bg-zinc-50/70 text-zinc-400 dark:bg-zinc-950/40 dark:text-zinc-600',
                  isToday && 'bg-indigo-50/35 dark:bg-indigo-500/10',
                  isSelected && 'ring-1 ring-inset ring-indigo-400 dark:ring-indigo-500/60',
                  isDropTarget && 'bg-indigo-100/60 ring-2 ring-inset ring-indigo-500 dark:bg-indigo-500/20',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDate(dateKey);
                      if (window.innerWidth >= 768) {
                        onOpenDayView(dateKey);
                      }
                    }}
                    aria-label={`View ${formatDayTitle(dateKey)}`}
                    className={cn(
                      'inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium transition-colors cursor-pointer',
                      isToday
                        ? 'bg-indigo-600 text-white dark:bg-indigo-500'
                        : inCurrentMonth
                          ? 'text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800'
                          : 'text-zinc-400 hover:bg-zinc-100 dark:text-zinc-600 dark:hover:bg-zinc-800',
                    )}
                  >
                    {parsed.day}
                  </button>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateForDate(dateKey);
                    }}
                    aria-label={`Add task on ${dateKey}`}
                    className="hidden h-5 w-5 items-center justify-center rounded text-zinc-400 opacity-0 transition-opacity hover:bg-zinc-100 hover:text-zinc-700 group-hover:opacity-100 focus:opacity-100 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 md:inline-flex cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Desktop task & revision pills */}
                <div className="mt-1.5 hidden flex-1 space-y-1 md:block">
                  {visibleRevisions.map((rev) => (
                    <CalendarRevisionPill
                      key={rev.id}
                      revision={rev}
                      timeZone={timeZone}
                      nowIso={nowIso}
                      onSelect={(r) => onSelectRevision?.(r)}
                    />
                  ))}
                  {visibleTasks.map((task) => (
                    <CalendarTaskPill
                      key={task.id}
                      task={task}
                      timeZone={timeZone}
                      nowIso={nowIso}
                      isRescheduling={reschedulingTaskId === task.id}
                      onSelect={onSelectTask}
                      onDragStart={onDragStartTask}
                      onDragEnd={onDragEndTask}
                    />
                  ))}
                  {hiddenCount > 0 ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenDayView(dateKey);
                      }}
                      className="w-full rounded px-1.5 py-0.5 text-left text-[11px] font-medium text-indigo-600 hover:bg-indigo-50 dark:text-indigo-400 dark:hover:bg-indigo-500/10 cursor-pointer"
                    >
                      +{hiddenCount} more
                    </button>
                  ) : null}
                </div>

                {/* Mobile compact task indicator dots */}
                {dayTasks.length > 0 ? (
                  <div className="mt-1 flex items-center justify-center gap-0.5 md:hidden">
                    {dayTasks.slice(0, 3).map((t) => (
                      <span
                        key={t.id}
                        className={cn(
                          'h-1.5 w-1.5 rounded-full',
                          t.status === 'completed' ? 'bg-emerald-500' : 'bg-indigo-500',
                        )}
                      />
                    ))}
                    {dayTasks.length > 3 ? (
                      <span className="text-[9px] font-medium text-zinc-500">+</span>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Mobile selected-day agenda */}
      <div className="rounded-xl border border-zinc-200/80 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-900/70 md:hidden">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {formatShortDayLabel(selectedDateKey).weekday},{' '}
              {formatShortDayLabel(selectedDateKey).monthShort}{' '}
              {formatShortDayLabel(selectedDateKey).dayNum}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {selectedDayTasks.length} scheduled
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary">{selectedDayTasks.length}</Badge>
            <Button size="sm" onClick={() => onCreateForDate(selectedDateKey)}>
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
          </div>
        </div>

        {selectedDayTasks.length === 0 && selectedDayRevisions.length === 0 ? (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            No tasks scheduled for this date.
          </p>
        ) : (
          <div className="space-y-1.5">
            {selectedDayRevisions.map((rev) => (
              <CalendarRevisionPill
                key={rev.id}
                revision={rev}
                timeZone={timeZone}
                nowIso={nowIso}
                showTime
                onSelect={(r) => onSelectRevision?.(r)}
              />
            ))}
            {selectedDayTasks.map((task) => (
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
    </div>
  );
}
