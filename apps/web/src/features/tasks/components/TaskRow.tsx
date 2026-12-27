import type { Folder, Tag, Task, TaskPriority, TaskStatus } from '@pls/shared-types';
import { Calendar, Check, FileText, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button, cn } from '../../../components/ui';
import { formatTaskDueDate } from '../utils/date-boundaries';
import { PriorityBadge } from './TaskBadge';

export interface TaskRowProps {
  task: Task;
  folders: Folder[];
  tags: Tag[];
  timeZone: string;
  onToggleComplete: (task: Task) => void;
  onChangeStatus: (task: Task, status: TaskStatus) => void;
  onChangePriority: (task: Task, priority: TaskPriority) => void;
  onOpenDetail: (task: Task) => void;
  onOpenNotes?: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
}

export function TaskRow({
  task,
  folders,
  tags,
  timeZone,
  onToggleComplete,
  onChangeStatus,
  onChangePriority,
  onOpenDetail,
  onOpenNotes,
  onEdit,
  onDelete,
}: TaskRowProps) {
  const isCompleted = task.status === 'completed';
  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  return (
    <div className="group flex flex-col gap-3 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 transition-colors hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/70 dark:hover:border-zinc-700 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <button
          type="button"
          onClick={() => onToggleComplete(task)}
          aria-label={isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`}
          className={cn(
            'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer',
            isCompleted
              ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500'
              : 'border-zinc-300 bg-white hover:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950',
          )}
        >
          {isCompleted ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : null}
        </button>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenDetail(task)}
              className={cn(
                'truncate text-left text-sm font-medium transition-colors hover:text-indigo-600 dark:hover:text-indigo-400 cursor-pointer',
                isCompleted
                  ? 'text-zinc-400 line-through dark:text-zinc-500'
                  : 'text-zinc-900 dark:text-zinc-100',
              )}
            >
              {task.title}
            </button>
            <PriorityBadge priority={task.priority} />
          </div>

          {task.description ? (
            <p className="line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
              {task.description}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
            {task.dueDate ? (
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" aria-hidden="true" />
                <span>{formatTaskDueDate(task.dueDate, timeZone)}</span>
              </span>
            ) : null}

            {task.folderIds.map((id) => {
              const folder = folderMap.get(id);
              return (
                <Link
                  key={id}
                  to={`/folders/${id}`}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: folder?.color ?? '#4f46e5' }}
                  />
                  <span>{folder?.name ?? 'Folder'}</span>
                </Link>
              );
            })}

            {task.tagIds.map((id) => {
              const tag = tagMap.get(id);
              return (
                <Link
                  key={id}
                  to={`/tags/${id}`}
                  className="inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium hover:opacity-80"
                  style={{
                    borderColor: tag?.color ?? '#e4e4e7',
                    backgroundColor: tag?.color ? `${tag.color}1a` : undefined,
                    color: tag?.color ?? undefined,
                  }}
                >
                  #{tag?.name ?? 'tag'}
                </Link>
              );
            })}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 pl-8 sm:pl-0">
        <select
          aria-label={`Status for ${task.title}`}
          value={task.status}
          onChange={(e) => onChangeStatus(task, e.target.value as TaskStatus)}
          className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
        >
          <option value="todo">To Do</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>

        <select
          aria-label={`Priority for ${task.title}`}
          value={task.priority}
          onChange={(e) => onChangePriority(task, e.target.value as TaskPriority)}
          className="h-7 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300"
        >
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="urgent">Urgent</option>
        </select>

        {onOpenNotes ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onOpenNotes(task)}
            aria-label={`Notes for ${task.title}`}
            className="h-7 px-2 text-xs"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Notes</span>
          </Button>
        ) : null}

        <Button
          variant="ghost"
          size="icon"
          onClick={() => onEdit(task)}
          aria-label={`Edit ${task.title}`}
          className="h-7 w-7"
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => onDelete(task)}
          aria-label={`Delete ${task.title}`}
          className="h-7 w-7 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
