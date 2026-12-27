import type { ListTasksQuery, Task, TaskPriority, TaskStatus } from '@pls/shared-types';
import { CheckSquare, ChevronLeft, ChevronRight, Hash, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Badge,
  Breadcrumbs,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
} from '../components/ui';
import { useTagsList } from '../features/tags/hooks/useTags';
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
import { getErrorMessage } from '../lib/error';
import { useAuthStore } from '../store/auth';

const PAGE_LIMIT = 15;

export function TagTasksPage() {
  const { tagId } = useParams<{ tagId: string }>();
  const user = useAuthStore((s) => s.user);
  const timeZone =
    user?.preferences.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const tagsQuery = useTagsList();
  const { folders, tags } = useTaskTaxonomy();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | TaskStatus>('');
  const [priorityFilter, setPriorityFilter] = useState<'' | TaskPriority>('');
  const [folderFilter, setFolderFilter] = useState('');
  const [sortBy, setSortBy] = useState<NonNullable<ListTasksQuery['sortBy']>>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [detailTask, setDetailTask] = useState<Task | null>(null);
  const [notesTask, setNotesTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<Task | null>(null);

  const tag = useMemo(
    () => (tagsQuery.data ?? []).find((t) => t.id === tagId) ?? null,
    [tagsQuery.data, tagId],
  );

  const query = useMemo<ListTasksQuery>(
    () => ({
      page,
      limit: PAGE_LIMIT,
      sortBy,
      sortOrder,
      ...(tagId ? { tagId } : {}),
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(priorityFilter ? { priority: priorityFilter } : {}),
      ...(folderFilter ? { folderId: folderFilter } : {}),
    }),
    [page, sortBy, sortOrder, tagId, search, statusFilter, priorityFilter, folderFilter],
  );

  const tasksQuery = useTasksList(query);

  if (tagsQuery.isLoading) {
    return (
      <PageContainer title="Tag" description="Loading tag...">
        <LoadingState label="Loading tag..." />
      </PageContainer>
    );
  }

  if (tagsQuery.isError) {
    return (
      <PageContainer title="Tag" description="Unable to load tag">
        <ErrorState
          message={getErrorMessage(tagsQuery.error, 'Failed to load tag')}
          onRetry={() => void tagsQuery.refetch()}
        />
      </PageContainer>
    );
  }

  if (!tag) {
    return (
      <PageContainer title="Tag not found" description="This tag may have been deleted.">
        <ErrorState message="Tag not found" />
      </PageContainer>
    );
  }

  const items = tasksQuery.data?.items ?? [];
  const totalTasks = tasksQuery.data?.meta.total ?? 0;
  const totalPages = tasksQuery.data?.meta.totalPages ?? 1;

  return (
    <PageContainer
      title={`#${tag.name}`}
      description="Tasks labeled with this tag."
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{totalTasks} tasks</Badge>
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
        <div className="flex items-center gap-3">
          <span
            className="flex h-8 w-8 items-center justify-center rounded-lg"
            style={{
              backgroundColor: tag.color ? `${tag.color}1a` : undefined,
              color: tag.color ?? '#4f46e5',
            }}
          >
            <Hash className="h-4 w-4" aria-hidden="true" />
          </span>
          <Breadcrumbs items={[{ label: 'Tags', to: '/tags' }, { label: `#${tag.name}` }]} />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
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

          <Select
            aria-label="Filter by status"
            value={statusFilter}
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
            aria-label="Sort by"
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, order] = e.target.value.split(':') as [
                NonNullable<ListTasksQuery['sortBy']>,
                'asc' | 'desc',
              ];
              setSortBy(field);
              setSortOrder(order);
              setPage(1);
            }}
            options={[
              { label: 'Newest first', value: 'createdAt:desc' },
              { label: 'Due date (asc)', value: 'dueDate:asc' },
              { label: 'Priority (high)', value: 'priority:desc' },
            ]}
          />
        </div>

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
            title="No tasks with this tag"
            description="Add a task with this tag to see it here."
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
                onToggleComplete={(t) =>
                  void updateTask.mutateAsync({
                    id: t.id,
                    input: { status: t.status === 'completed' ? 'todo' : 'completed' },
                  })
                }
                onChangeStatus={(t, s) =>
                  void updateTask.mutateAsync({ id: t.id, input: { status: s } })
                }
                onChangePriority={(t, p) =>
                  void updateTask.mutateAsync({ id: t.id, input: { priority: p } })
                }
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
        defaultTagIds={tagId ? [tagId] : []}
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
        onConfirm={() => {
          if (deletingTask) {
            void deleteTask.mutateAsync(deletingTask.id).then(() => setDeletingTask(null));
          }
        }}
        title="Delete task"
        description={`Are you sure you want to delete "${deletingTask?.title ?? ''}"?`}
        confirmLabel="Delete"
        loading={deleteTask.isPending}
      />
    </PageContainer>
  );
}
