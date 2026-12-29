import type { ListTasksQuery, Task, TaskPriority, TaskStatus } from '@pls/shared-types';
import { CheckSquare, ChevronLeft, ChevronRight, Plus, Search, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  cn,
} from '../components/ui';
import { ExportMenuButton } from '../features/import-export/components/ExportMenuButton';
import { ImportPlanDialog } from '../features/import-export/components/ImportPlanDialog';
import { TaskNotesDialog } from '../features/notes/components/TaskNotesDialog';
import { TaskDetailDialog } from '../features/tasks/components/TaskDetailDialog';
import { TaskFormDialog } from '../features/tasks/components/TaskFormDialog';
import { TaskRow } from '../features/tasks/components/TaskRow';
import {
  useDeleteTask,
  useTaskTaxonomy,
  useTasksList,
  useUpdateTask,
} from '../features/tasks/hooks/useTasks';
import { getDayBoundaries } from '../features/tasks/utils/date-boundaries';
import { getErrorMessage } from '../lib/error';
import { useAuthStore } from '../store/auth';

type TaskView = 'all' | 'today' | 'upcoming' | 'completed';

const PAGE_LIMIT = 15;

export function TasksPage() {
  const user = useAuthStore((s) => s.user);
  const timeZone =
    user?.preferences.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const boundaries = useMemo(() => getDayBoundaries(timeZone), [timeZone]);

  const [view, setView] = useState<TaskView>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | TaskStatus>('');
  const [priorityFilter, setPriorityFilter] = useState<'' | TaskPriority>('');
  const [folderFilter, setFolderFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [sortBy, setSortBy] = useState<NonNullable<ListTasksQuery['sortBy']>>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [notesTask, setNotesTask] = useState<Task | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);

  const query = useMemo<ListTasksQuery>(() => {
    const base: ListTasksQuery = {
      page,
      limit: PAGE_LIMIT,
      sortBy,
      sortOrder,
    };

    if (search.trim()) base.search = search.trim();
    if (priorityFilter) base.priority = priorityFilter;
    if (folderFilter) base.folderId = folderFilter;
    if (tagFilter) base.tagId = tagFilter;

    if (view === 'completed') {
      base.status = 'completed';
    } else if (statusFilter) {
      base.status = statusFilter;
    }

    if (view === 'today') {
      base.dueAfter = boundaries.startOfTodayIso;
      base.dueBefore = boundaries.endOfTodayIso;
    } else if (view === 'upcoming') {
      base.dueAfter = boundaries.startOfTomorrowIso;
      base.dueBefore = boundaries.endOfUpcomingIso;
    }

    return base;
  }, [
    page,
    sortBy,
    sortOrder,
    search,
    priorityFilter,
    folderFilter,
    tagFilter,
    view,
    statusFilter,
    boundaries,
  ]);

  const tasksQuery = useTasksList(query);
  const { folders, tags } = useTaskTaxonomy();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  function handleViewChange(nextView: TaskView) {
    setView(nextView);
    setPage(1);
  }

  async function handleToggleComplete(task: Task) {
    setMutationError(null);
    const nextStatus: TaskStatus = task.status === 'completed' ? 'todo' : 'completed';
    try {
      await updateTask.mutateAsync({ id: task.id, input: { status: nextStatus } });
    } catch (err) {
      setMutationError(getErrorMessage(err, 'Failed to update task status'));
    }
  }

  async function handleChangeStatus(task: Task, status: TaskStatus) {
    setMutationError(null);
    try {
      await updateTask.mutateAsync({ id: task.id, input: { status } });
    } catch (err) {
      setMutationError(getErrorMessage(err, 'Failed to update task status'));
    }
  }

  async function handleChangePriority(task: Task, priority: TaskPriority) {
    setMutationError(null);
    try {
      await updateTask.mutateAsync({ id: task.id, input: { priority } });
    } catch (err) {
      setMutationError(getErrorMessage(err, 'Failed to update task priority'));
    }
  }

  async function handleConfirmDelete() {
    if (!deletingTask) return;
    setMutationError(null);
    try {
      await deleteTask.mutateAsync(deletingTask.id);
      setDeletingTask(null);
    } catch (err) {
      setMutationError(getErrorMessage(err, 'Failed to delete task'));
    }
  }

  const totalTasks = tasksQuery.data?.meta.total ?? 0;
  const totalPages = tasksQuery.data?.meta.totalPages ?? 1;
  const items = tasksQuery.data?.items ?? [];

  return (
    <PageContainer
      title="My Tasks"
      description="Organize, prioritize, and track your daily tasks."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{totalTasks} tasks</Badge>
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import</span>
          </Button>
          <ExportMenuButton dataType="tasks" />
          <Button
            onClick={() => {
              setEditingTask(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Task</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* View Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Task views"
            className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            {(
              [
                { id: 'all', label: 'All Tasks' },
                { id: 'today', label: 'Today' },
                { id: 'upcoming', label: 'Upcoming' },
                { id: 'completed', label: 'Completed' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={view === tab.id}
                onClick={() => handleViewChange(tab.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  view === tab.id
                    ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="w-full sm:w-64">
            <Input
              aria-label="Search tasks"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search tasks..."
              leftIcon={<Search className="h-4 w-4" />}
            />
          </div>
        </div>

        {/* Filter & Sort Controls */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <Select
            aria-label="Filter by status"
            disabled={view === 'completed'}
            value={view === 'completed' ? 'completed' : statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as '' | TaskStatus);
              setPage(1);
            }}
            options={[
              { label: 'All statuses', value: '' },
              { label: 'To Do', value: 'todo' },
              { label: 'In Progress', value: 'in_progress' },
              { label: 'Completed', value: 'completed' },
              { label: 'Cancelled', value: 'cancelled' },
            ]}
          />

          <Select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as '' | TaskPriority);
              setPage(1);
            }}
            options={[
              { label: 'All priorities', value: '' },
              { label: 'Urgent', value: 'urgent' },
              { label: 'High', value: 'high' },
              { label: 'Medium', value: 'medium' },
              { label: 'Low', value: 'low' },
            ]}
          />

          <Select
            aria-label="Filter by folder"
            value={folderFilter}
            onChange={(e) => {
              setFolderFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { label: 'All folders', value: '' },
              ...folders.map((f) => ({ label: f.name, value: f.id })),
            ]}
          />

          <Select
            aria-label="Filter by tag"
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
            }}
            options={[
              { label: 'All tags', value: '' },
              ...tags.map((t) => ({ label: `#${t.name}`, value: t.id })),
            ]}
          />

          <Select
            aria-label="Sort by"
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as NonNullable<ListTasksQuery['sortBy']>);
              setPage(1);
            }}
            options={[
              { label: 'Created date', value: 'createdAt' },
              { label: 'Due date', value: 'dueDate' },
              { label: 'Priority', value: 'priority' },
            ]}
          />

          <Select
            aria-label="Sort order"
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'asc' | 'desc');
              setPage(1);
            }}
            options={[
              { label: 'Descending', value: 'desc' },
              { label: 'Ascending', value: 'asc' },
            ]}
          />
        </div>

        {mutationError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            {mutationError}
          </div>
        ) : null}

        {/* Task List */}
        {tasksQuery.isLoading ? (
          <LoadingState label="Loading tasks..." />
        ) : tasksQuery.isError ? (
          <ErrorState
            message={getErrorMessage(tasksQuery.error, 'Failed to load tasks')}
            onRetry={() => void tasksQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<CheckSquare className="h-5 w-5" aria-hidden="true" />}
            title="No tasks found"
            description="Try adjusting your filters or create a new task to get started."
            action={
              <Button
                size="sm"
                onClick={() => {
                  setEditingTask(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Task</span>
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {items.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                folders={folders}
                tags={tags}
                timeZone={timeZone}
                onToggleComplete={(t) => void handleToggleComplete(t)}
                onChangeStatus={(t, s) => void handleChangeStatus(t, s)}
                onChangePriority={(t, p) => void handleChangePriority(t, p)}
                onOpenDetail={(t) => setDetailTask(t)}
                onOpenNotes={(t) => setNotesTask(t)}
                onEdit={(t) => {
                  setEditingTask(t);
                  setFormOpen(true);
                }}
                onDelete={(t) => setDeletingTask(t)}
              />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <TaskFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
        task={editingTask}
        folders={folders}
        tags={tags}
      />

      <TaskDetailDialog
        task={detailTask}
        onClose={() => setDetailTask(null)}
        onOpenNotes={(t) => setNotesTask(t)}
        onEdit={(t) => {
          setEditingTask(t);
          setFormOpen(true);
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

      <ConfirmDialog
        open={Boolean(deletingTask)}
        onClose={() => setDeletingTask(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete task"
        description={`Are you sure you want to delete "${deletingTask?.title ?? ''}"? Notes linked only to this task will also be removed.`}
        confirmLabel="Delete"
        loading={deleteTask.isPending}
      />

      <ImportPlanDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </PageContainer>
  );
}
