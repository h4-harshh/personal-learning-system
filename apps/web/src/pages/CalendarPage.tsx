import type { Revision, Task, TaskPriority, TaskStatus } from '@pls/shared-types';
import { CheckCircle2, X } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import { ErrorState, LoadingState } from '../components/ui';
import {
  CalendarHeader,
  type CalendarItemTypeFilter,
  type CalendarViewMode,
} from '../features/calendar/components/CalendarHeader';
import { DayView } from '../features/calendar/components/DayView';
import { MonthView } from '../features/calendar/components/MonthView';
import { WeekView } from '../features/calendar/components/WeekView';
import { useCalendarTasks } from '../features/calendar/hooks/useCalendarTasks';
import {
  buildDueDateIsoForDateKey,
  formatDayTitle,
  formatMonthTitle,
  formatWeekRangeLabel,
  getCalendarDateKey,
  getMonthGridDays,
  getWeekDays,
  getZonedDateRangeIso,
  parseDateKey,
  resolveSafeTimeZone,
  shiftDateKey,
  shiftMonth,
} from '../features/calendar/utils/calendar-dates';
import { TaskNotesDialog } from '../features/notes/components/TaskNotesDialog';
import { RevisionDetailDialog } from '../features/revisions/components/RevisionDetailDialog';
import { useRevisionsList } from '../features/revisions/hooks/useRevisions';
import { TaskDetailDialog } from '../features/tasks/components/TaskDetailDialog';
import { TaskFormDialog } from '../features/tasks/components/TaskFormDialog';
import { useTaskTaxonomy, useUpdateTask } from '../features/tasks/hooks/useTasks';
import { getErrorMessage } from '../lib/error';
import { useAuthStore } from '../store/auth';

export function CalendarPage() {
  const user = useAuthStore((s) => s.user);
  const timeZone = resolveSafeTimeZone(user?.preferences.timezone);
  const now = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => getCalendarDateKey(now, timeZone), [now, timeZone]);
  const nowIso = now.toISOString();

  const [view, setView] = useState<CalendarViewMode>('month');
  const [anchorDateKey, setAnchorDateKey] = useState<string>(todayKey);
  const [statusFilter, setStatusFilter] = useState<TaskStatus | ''>('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | ''>('');
  const [folderFilter, setFolderFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [itemTypeFilter, setItemTypeFilter] = useState<CalendarItemTypeFilter>('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [defaultDueDate, setDefaultDueDate] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [notesTask, setNotesTask] = useState<Task | null>(null);
  const [selectedRevision, setSelectedRevision] = useState<Revision | null>(null);

  const draggedTaskRef = useRef<Task | null>(null);
  const [reschedulingTaskId, setReschedulingTaskId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const anchorParsed = useMemo(() => parseDateKey(anchorDateKey), [anchorDateKey]);

  const monthGridDays = useMemo(
    () => getMonthGridDays(anchorParsed.year, anchorParsed.month),
    [anchorParsed.year, anchorParsed.month],
  );
  const weekDays = useMemo(() => getWeekDays(anchorDateKey), [anchorDateKey]);

  const { startIso: dueAfter, endIso: dueBefore } = useMemo(() => {
    if (view === 'month') {
      return getZonedDateRangeIso(
        monthGridDays[0]!,
        monthGridDays[monthGridDays.length - 1]!,
        timeZone,
      );
    }
    if (view === 'week') {
      return getZonedDateRangeIso(weekDays[0]!, weekDays[6]!, timeZone);
    }
    return getZonedDateRangeIso(anchorDateKey, anchorDateKey, timeZone);
  }, [view, monthGridDays, weekDays, anchorDateKey, timeZone]);

  const periodLabel = useMemo(() => {
    if (view === 'month') {
      return formatMonthTitle(anchorParsed.year, anchorParsed.month);
    }
    if (view === 'week') {
      return formatWeekRangeLabel(weekDays);
    }
    return formatDayTitle(anchorDateKey);
  }, [view, anchorParsed.year, anchorParsed.month, weekDays, anchorDateKey]);

  const calendarQuery = useCalendarTasks({
    dueAfter,
    dueBefore,
    status: statusFilter,
    priority: priorityFilter,
    folderId: folderFilter,
    tagId: tagFilter,
    timeZone,
  });
  const revisionsQuery = useRevisionsList({
    page: 1,
    limit: 100,
    status: 'pending',
    dueAfter,
    dueBefore,
  });
  const revisionsByDate = useMemo(() => {
    const map = new Map<string, Revision[]>();
    for (const rev of revisionsQuery.data?.items ?? []) {
      try {
        const key = getCalendarDateKey(rev.scheduledDate, timeZone);
        const list = map.get(key);
        if (list) list.push(rev);
        else map.set(key, [rev]);
      } catch {
        // Ignore malformed dates
      }
    }
    return map;
  }, [revisionsQuery.data?.items, timeZone]);
  const visibleTasksByDate = useMemo(
    () => (itemTypeFilter === 'revisions' ? new Map<string, Task[]>() : calendarQuery.tasksByDate),
    [itemTypeFilter, calendarQuery.tasksByDate],
  );
  const visibleRevisionsByDate = useMemo(
    () => (itemTypeFilter === 'tasks' ? new Map<string, Revision[]>() : revisionsByDate),
    [itemTypeFilter, revisionsByDate],
  );
  const { folders, tags } = useTaskTaxonomy();
  const updateTaskMutation = useUpdateTask();

  function handlePrevious() {
    setAnchorDateKey((currentKey) => {
      if (view === 'month') {
        const parsed = parseDateKey(currentKey);
        const prev = shiftMonth(parsed.year, parsed.month, -1);
        return `${prev.year}-${String(prev.month).padStart(2, '0')}-01`;
      }
      if (view === 'week') {
        return shiftDateKey(currentKey, -7);
      }
      return shiftDateKey(currentKey, -1);
    });
  }

  function handleNext() {
    setAnchorDateKey((currentKey) => {
      if (view === 'month') {
        const parsed = parseDateKey(currentKey);
        const next = shiftMonth(parsed.year, parsed.month, 1);
        return `${next.year}-${String(next.month).padStart(2, '0')}-01`;
      }
      if (view === 'week') {
        return shiftDateKey(currentKey, 7);
      }
      return shiftDateKey(currentKey, 1);
    });
  }

  function handleToday() {
    setAnchorDateKey(todayKey);
  }

  function handleOpenCreateForDate(dateKey: string) {
    setDefaultDueDate(buildDueDateIsoForDateKey(dateKey, timeZone));
    setEditingTask(null);
    setCreateOpen(true);
  }

  function handleOpenDayView(dateKey: string) {
    setAnchorDateKey(dateKey);
    setView('day');
  }

  function handleDragStartTask(task: Task, e: React.DragEvent<HTMLButtonElement>) {
    draggedTaskRef.current = task;
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', task.id);
    }
  }

  function handleDragEndTask() {
    draggedTaskRef.current = null;
  }

  async function handleDropOnDate(targetDateKey: string, e: React.DragEvent<HTMLElement>) {
    const fallbackId = e.dataTransfer?.getData('text/plain');
    const task =
      draggedTaskRef.current ??
      (fallbackId ? calendarQuery.tasks.find((item) => item.id === fallbackId) ?? null : null);

    draggedTaskRef.current = null;

    if (!task) return;
    if (reschedulingTaskId === task.id) return;

    if (task.dueDate) {
      const currentKey = getCalendarDateKey(task.dueDate, timeZone);
      if (currentKey === targetDateKey) {
        return;
      }
    }

    const nextDueIso = buildDueDateIsoForDateKey(targetDateKey, timeZone, task.dueDate);
    setReschedulingTaskId(task.id);
    setFeedback(null);

    try {
      await updateTaskMutation.mutateAsync({
        id: task.id,
        input: { dueDate: nextDueIso },
      });
      setFeedback({
        type: 'success',
        message: `Rescheduled "${task.title}" to ${formatDayTitle(targetDateKey)}`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: getErrorMessage(err, 'Failed to reschedule task'),
      });
    } finally {
      setReschedulingTaskId(null);
    }
  }

  function handleToggleComplete(task: Task) {
    const nextStatus: TaskStatus = task.status === 'completed' ? 'todo' : 'completed';
    updateTaskMutation.mutate({ id: task.id, input: { status: nextStatus } });
  }

  const activeDetailTask = useMemo(() => {
    if (!detailTask) return null;
    return calendarQuery.tasks.find((t) => t.id === detailTask.id) ?? detailTask;
  }, [detailTask, calendarQuery.tasks]);

  return (
    <PageContainer
      title="Calendar"
      description={`Schedule and reschedule tasks in ${timeZone}.`}
    >

      <div className="space-y-4">
        <CalendarHeader
          view={view}
          onViewChange={setView}
          periodLabel={periodLabel}
          onPrevious={handlePrevious}
          onNext={handleNext}
          onToday={handleToday}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          priorityFilter={priorityFilter}
          onPriorityFilterChange={setPriorityFilter}
          folderFilter={folderFilter}
          onFolderFilterChange={setFolderFilter}
          tagFilter={tagFilter}
          onTagFilterChange={setTagFilter}
          itemTypeFilter={itemTypeFilter}
          onItemTypeFilterChange={setItemTypeFilter}
          folders={folders}
          tags={tags}
          onClearFilters={() => {
            setStatusFilter('');
            setPriorityFilter('');
            setFolderFilter('');
            setTagFilter('');
            setItemTypeFilter('all');
          }}
          onAddTask={() => handleOpenCreateForDate(anchorDateKey)}
        />

        {feedback ? (
          <div
            role="status"
            className={
              feedback.type === 'success'
                ? 'flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'flex items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
            }
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : null}
              <span>{feedback.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {calendarQuery.isLoading ? (
          <LoadingState label="Loading scheduled tasks..." />
        ) : calendarQuery.isError ? (
          <ErrorState
            message={getErrorMessage(calendarQuery.error, 'Failed to load calendar tasks')}
            onRetry={() => void calendarQuery.refetch()}
          />
        ) : view === 'month' ? (
          <MonthView
            year={anchorParsed.year}
            month={anchorParsed.month}
            gridDays={monthGridDays}
            todayKey={todayKey}
            selectedDateKey={anchorDateKey}
            timeZone={timeZone}
            nowIso={nowIso}
            tasksByDate={visibleTasksByDate}
            revisionsByDate={visibleRevisionsByDate}
            reschedulingTaskId={reschedulingTaskId}
            onSelectDate={setAnchorDateKey}
            onOpenDayView={handleOpenDayView}
            onCreateForDate={handleOpenCreateForDate}
            onSelectTask={setDetailTask}
            onSelectRevision={setSelectedRevision}
            onDragStartTask={handleDragStartTask}
            onDragEndTask={handleDragEndTask}
            onDropOnDate={(dateKey, e) => void handleDropOnDate(dateKey, e)}
          />
        ) : view === 'week' ? (
          <WeekView
            weekDays={weekDays}
            todayKey={todayKey}
            timeZone={timeZone}
            nowIso={nowIso}
            tasksByDate={visibleTasksByDate}
            revisionsByDate={visibleRevisionsByDate}
            reschedulingTaskId={reschedulingTaskId}
            onOpenDayView={handleOpenDayView}
            onCreateForDate={handleOpenCreateForDate}
            onSelectTask={setDetailTask}
            onSelectRevision={setSelectedRevision}
            onDragStartTask={handleDragStartTask}
            onDragEndTask={handleDragEndTask}
            onDropOnDate={(dateKey, e) => void handleDropOnDate(dateKey, e)}
          />
        ) : (
          <DayView
            dateKey={anchorDateKey}
            todayKey={todayKey}
            timeZone={timeZone}
            nowIso={nowIso}
            tasks={visibleTasksByDate.get(anchorDateKey) ?? []}
            revisions={visibleRevisionsByDate.get(anchorDateKey) ?? []}
            folders={folders}
            tags={tags}
            onCreateForDate={handleOpenCreateForDate}
            onSelectTask={setDetailTask}
            onSelectRevision={setSelectedRevision}
            onToggleComplete={handleToggleComplete}
          />
        )}
      </div>

      <TaskFormDialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setEditingTask(null);
          setDefaultDueDate(null);
        }}
        task={editingTask}
        defaultDueDate={defaultDueDate}
        folders={folders}
        tags={tags}
      />

      <TaskDetailDialog
        task={activeDetailTask}
        onClose={() => setDetailTask(null)}
        onEdit={(task) => {
          setDetailTask(null);
          setEditingTask(task);
          setDefaultDueDate(null);
          setCreateOpen(true);
        }}
        onOpenNotes={(task) => {
          setDetailTask(null);
          setNotesTask(task);
        }}
        folders={folders}
        tags={tags}
        timeZone={timeZone}
      />

      <TaskNotesDialog
        task={notesTask}
        onClose={() => setNotesTask(null)}
        folders={folders}
        tags={tags}
      />

      <RevisionDetailDialog
        revision={selectedRevision}
        onClose={() => setSelectedRevision(null)}
        timeZone={timeZone}
      />
    </PageContainer>
  );
}
