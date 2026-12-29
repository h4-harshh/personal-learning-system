import type { Folder, Tag, Task } from '@pls/shared-types';
import { Calendar, Clock, FolderKanban, RotateCcw, Tag as TagIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Dialog } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { useCreateRevisionSchedule } from '../../revisions/hooks/useRevisions';
import { formatTaskDueDate } from '../utils/date-boundaries';
import { PriorityBadge, StatusBadge } from './TaskBadge';

export interface TaskDetailDialogProps {
  task: Task | null;
  onClose: () => void;
  onOpenNotes?: (task: Task) => void;
  onEdit: (task: Task) => void;
  folders: Folder[];
  tags: Tag[];
  timeZone: string;
}

export function TaskDetailDialog({
  task,
  onClose,
  onOpenNotes,
  onEdit,
  folders,
  tags,
  timeZone,
}: TaskDetailDialogProps) {
  const createRevision = useCreateRevisionSchedule();
  const [revisionMsg, setRevisionMsg] = useState<string | null>(null);

  if (!task) return null;

  async function handleScheduleRevision() {
    if (!task) return;
    setRevisionMsg(null);
    try {
      await createRevision.mutateAsync({ taskId: task.id });
      setRevisionMsg('Revision schedule started (Day 1).');
    } catch (err) {
      setRevisionMsg(getErrorMessage(err, 'Could not schedule revision'));
    }
  }

  const folderMap = new Map(folders.map((f) => [f.id, f]));
  const tagMap = new Map(tags.map((t) => [t.id, t]));

  return (
    <Dialog
      open={Boolean(task)}
      onClose={onClose}
      title={task.title}
      className="max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          {onOpenNotes ? (
            <Button
              variant="secondary"
              onClick={() => {
                onClose();
                onOpenNotes(task);
              }}
            >
              Notes
            </Button>
          ) : null}
          <Button
            variant="outline"
            onClick={() => void handleScheduleRevision()}
            loading={createRevision.isPending}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Schedule Revision</span>
          </Button>
          <Button
            onClick={() => {
              onClose();
              onEdit(task);
            }}
          >
            Edit task
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={task.status} />
          <PriorityBadge priority={task.priority} />
          {task.recurrence ? (
            <Badge variant="outline">
              Repeats {task.recurrence.frequency} (every {task.recurrence.interval})
            </Badge>
          ) : null}
        </div>
        {revisionMsg ? (
          <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
            {revisionMsg}
          </p>
        ) : null}

        {task.description ? (
          <p className="whitespace-pre-wrap rounded-lg bg-zinc-50 p-3 text-xs text-zinc-700 dark:bg-zinc-950 dark:text-zinc-300">
            {task.description}
          </p>
        ) : (
          <p className="text-xs italic text-zinc-400">No description provided.</p>
        )}

        <div className="grid grid-cols-1 gap-2 text-xs text-zinc-600 dark:text-zinc-400 sm:grid-cols-2">
          <div className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Due: {formatTaskDueDate(task.dueDate, timeZone)}</span>
          </div>
          {task.estimatedDurationMinutes !== null ? (
            <div className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Estimated: {task.estimatedDurationMinutes} min</span>
            </div>
          ) : null}
        </div>

        {task.folderIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <FolderKanban className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            {task.folderIds.map((id) => {
              const folder = folderMap.get(id);
              return (
                <Link
                  key={id}
                  to={`/folders/${id}`}
                  onClick={onClose}
                  className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: folder?.color ?? '#4f46e5' }}
                  />
                  <span>{folder?.name ?? id}</span>
                </Link>
              );
            })}
          </div>
        ) : null}

        {task.tagIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <TagIcon className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
            {task.tagIds.map((id) => {
              const tag = tagMap.get(id);
              return (
                <Link
                  key={id}
                  to={`/tags/${id}`}
                  onClick={onClose}
                  className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium hover:opacity-80"
                  style={{
                    borderColor: tag?.color ?? '#e4e4e7',
                    backgroundColor: tag?.color ? `${tag.color}1a` : undefined,
                    color: tag?.color ?? undefined,
                  }}
                >
                  #{tag?.name ?? id}
                </Link>
              );
            })}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
