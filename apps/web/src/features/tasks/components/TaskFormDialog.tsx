import type {
  CreateTaskRequest,
  Folder,
  RecurrenceFrequency,
  Tag,
  Task,
  TaskPriority,
  TaskStatus,
  UpdateTaskRequest,
} from '@pls/shared-types';
import { createTaskSchema, updateTaskSchema } from '@pls/shared-validation';
import { X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button, Dialog, Input, Select, Textarea } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import {
  buildTreeFromFolders,
  flattenFolderTree,
} from '../../folders/utils/folder-helpers';
import { useCreateTask, useUpdateTask } from '../hooks/useTasks';
import {
  fromDateTimeLocalInputValue,
  toDateTimeLocalInputValue,
} from '../utils/date-boundaries';

export interface TaskFormDialogProps {
  open: boolean;
  onClose: () => void;
  task?: Task | null;
  defaultFolderIds?: string[];
  defaultTagIds?: string[];
  defaultRoadmapNodeIds?: string[];
  defaultDueDate?: string | null;
  folders: Folder[];
  tags: Tag[];
}

interface FormFieldErrors {
  title?: string;
  dueDate?: string;
  estimatedDurationMinutes?: string;
}

const EMPTY_IDS: string[] = [];

export function TaskFormDialog({
  open,
  onClose,
  task,
  defaultFolderIds = EMPTY_IDS,
  defaultTagIds = EMPTY_IDS,
  defaultRoadmapNodeIds = EMPTY_IDS,
  defaultDueDate = null,
  folders,
  tags,
}: TaskFormDialogProps) {
  const isEdit = Boolean(task);
  const createMutation = useCreateTask();
  const updateMutation = useUpdateTask();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const hierarchicalFolders = useMemo(
    () => flattenFolderTree(buildTreeFromFolders(folders)),
    [folders],
  );
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [recurrenceFreq, setRecurrenceFreq] = useState<'none' | RecurrenceFrequency>('none');
  const [recurrenceInterval, setRecurrenceInterval] = useState('1');
  const [fieldErrors, setFieldErrors] = useState<FormFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);

  const defaultFoldersKey = defaultFolderIds.join(',');
  const defaultTagsKey = defaultTagIds.join(',');
  const defaultRoadmapNodesKey = defaultRoadmapNodeIds.join(',');

  useEffect(() => {
    if (!open) return;
    setFieldErrors({});
    setFormError(null);

    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? '');
      setStatus(task.status);
      setPriority(task.priority);
      setStartDate(toDateTimeLocalInputValue(task.startDate));
      setDueDate(toDateTimeLocalInputValue(task.dueDate));
      setEstimatedMinutes(
        task.estimatedDurationMinutes !== null ? String(task.estimatedDurationMinutes) : '',
      );
      setSelectedFolderIds(task.folderIds);
      setSelectedTagIds(task.tagIds);
      setRecurrenceFreq(task.recurrence?.frequency ?? 'none');
      setRecurrenceInterval(task.recurrence ? String(task.recurrence.interval) : '1');
    } else {
      setTitle('');
      setDescription('');
      setStatus('todo');
      setPriority('medium');
      setStartDate('');
      setDueDate(defaultDueDate ? toDateTimeLocalInputValue(defaultDueDate) : '');
      setEstimatedMinutes('');
      setSelectedFolderIds(defaultFoldersKey ? defaultFoldersKey.split(',') : []);
      setSelectedTagIds(defaultTagsKey ? defaultTagsKey.split(',') : []);
      setRecurrenceFreq('none');
      setRecurrenceInterval('1');
    }
  }, [open, task, defaultFoldersKey, defaultTagsKey, defaultDueDate]);

  function toggleSelection(id: string, list: string[], setter: (next: string[]) => void) {
    if (list.includes(id)) {
      setter(list.filter((item) => item !== id));
    } else {
      setter([...list, id]);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setFieldErrors({});
    setFormError(null);

    const parsedDuration =
      estimatedMinutes.trim().length > 0 ? Number(estimatedMinutes) : null;
    const startIso = fromDateTimeLocalInputValue(startDate);
    const dueIso = fromDateTimeLocalInputValue(dueDate);
    const recurrence =
      recurrenceFreq === 'none'
        ? null
        : {
            frequency: recurrenceFreq,
            interval: Math.max(1, Number(recurrenceInterval) || 1),
          };

    if (isEdit && task) {
      const payload: UpdateTaskRequest = {
        title: title.trim(),
        description: description.trim().length > 0 ? description.trim() : null,
        status,
        priority,
        startDate: startIso,
        dueDate: dueIso,
        estimatedDurationMinutes: parsedDuration,
        folderIds: selectedFolderIds,
        tagIds: selectedTagIds,
        recurrence,
      };

      const validated = updateTaskSchema.safeParse(payload);
      if (!validated.success) {
        const errs = validated.error.flatten().fieldErrors;
        setFieldErrors({
          title: errs.title?.[0],
          dueDate: errs.dueDate?.[0],
          estimatedDurationMinutes: errs.estimatedDurationMinutes?.[0],
        });
        return;
      }

      try {
        await updateMutation.mutateAsync({ id: task.id, input: validated.data });
        onClose();
      } catch (err) {
        setFormError(getErrorMessage(err, 'Failed to update task'));
      }
      return;
    }

    const resolvedRoadmapNodeIds = defaultRoadmapNodesKey
      ? defaultRoadmapNodesKey.split(',')
      : [];

    const createPayload: CreateTaskRequest = {
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      status,
      priority,
      startDate: startIso,
      dueDate: dueIso,
      estimatedDurationMinutes: parsedDuration,
      folderIds: selectedFolderIds,
      tagIds: selectedTagIds,
      ...(resolvedRoadmapNodeIds.length > 0 ? { roadmapNodeIds: resolvedRoadmapNodeIds } : {}),
      recurrence,
    };

    const validated = createTaskSchema.safeParse(createPayload);
    if (!validated.success) {
      const errs = validated.error.flatten().fieldErrors;
      setFieldErrors({
        title: errs.title?.[0],
        dueDate: errs.dueDate?.[0],
        estimatedDurationMinutes: errs.estimatedDurationMinutes?.[0],
      });
      return;
    }

    try {
      await createMutation.mutateAsync(validated.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to create task'));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Task' : 'New Task'}
      description={isEdit ? 'Update task details and associations.' : 'Create a new task.'}
      className="max-w-lg max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
        {formError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            {formError}
          </div>
        ) : null}

        <Input
          label="Title"
          required
          disabled={isSaving}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={fieldErrors.title}
          placeholder="What needs to be done?"
        />

        <Textarea
          label="Description"
          disabled={isSaving}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional details, links, or notes..."
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Status"
            disabled={isSaving}
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
            options={[
              { label: 'To Do', value: 'todo' },
              { label: 'In Progress', value: 'in_progress' },
              { label: 'Completed', value: 'completed' },
              { label: 'Cancelled', value: 'cancelled' },
            ]}
          />

          <Select
            label="Priority"
            disabled={isSaving}
            value={priority}
            onChange={(e) => setPriority(e.target.value as TaskPriority)}
            options={[
              { label: 'Low', value: 'low' },
              { label: 'Medium', value: 'medium' },
              { label: 'High', value: 'high' },
              { label: 'Urgent', value: 'urgent' },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Start date"
            type="datetime-local"
            disabled={isSaving}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />

          <Input
            label="Due date"
            type="datetime-local"
            disabled={isSaving}
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            error={fieldErrors.dueDate}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input
            label="Est. duration (min)"
            type="number"
            min={0}
            disabled={isSaving}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            error={fieldErrors.estimatedDurationMinutes}
            placeholder="30"
          />

          <Select
            label="Recurrence"
            disabled={isSaving}
            value={recurrenceFreq}
            onChange={(e) => setRecurrenceFreq(e.target.value as 'none' | RecurrenceFrequency)}
            options={[
              { label: 'None', value: 'none' },
              { label: 'Daily', value: 'daily' },
              { label: 'Weekly', value: 'weekly' },
              { label: 'Monthly', value: 'monthly' },
              { label: 'Custom', value: 'custom' },
            ]}
          />

          {recurrenceFreq !== 'none' ? (
            <Input
              label="Interval"
              type="number"
              min={1}
              max={365}
              disabled={isSaving}
              value={recurrenceInterval}
              onChange={(e) => setRecurrenceInterval(e.target.value)}
            />
          ) : null}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Folders
            </span>
            <Link
              to="/folders"
              onClick={onClose}
              className="text-[11px] font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Manage folders
            </Link>
          </div>

          {selectedFolderIds.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {selectedFolderIds.map((id) => {
                const f = folderMap.get(id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200"
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: f?.color ?? '#4f46e5' }}
                    />
                    <span>{f?.name ?? id}</span>
                    <button
                      type="button"
                      aria-label={`Remove folder ${f?.name ?? id}`}
                      disabled={isSaving}
                      onClick={() =>
                        setSelectedFolderIds((prev) => prev.filter((item) => item !== id))
                      }
                      className="rounded p-0.5 hover:bg-zinc-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          ) : null}

          {hierarchicalFolders.length > 0 ? (
            <div className="max-h-32 space-y-1 overflow-y-auto rounded-lg border border-zinc-200 p-2 dark:border-zinc-800">
              {hierarchicalFolders.map(({ folder: f, depth }) => {
                const checked = selectedFolderIds.includes(f.id);
                return (
                  <label
                    key={f.id}
                    className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-zinc-50 dark:hover:bg-zinc-800/60 cursor-pointer"
                    style={{ paddingLeft: `${depth * 14 + 6}px` }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isSaving}
                      onChange={() =>
                        toggleSelection(f.id, selectedFolderIds, setSelectedFolderIds)
                      }
                    />
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: f.color ?? '#4f46e5' }}
                    />
                    <span className="truncate">{f.name}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No folders yet. Create folders on the Folders page.
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Tags
            </span>
            <Link
              to="/tags"
              onClick={onClose}
              className="text-[11px] font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
            >
              Manage tags
            </Link>
          </div>

          {selectedTagIds.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {selectedTagIds.map((id) => {
                const t = tagMap.get(id);
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs"
                    style={{
                      borderColor: t?.color ?? '#e4e4e7',
                      backgroundColor: t?.color ? `${t.color}1a` : undefined,
                      color: t?.color ?? undefined,
                    }}
                  >
                    <span>#{t?.name ?? id}</span>
                    <button
                      type="button"
                      aria-label={`Remove tag ${t?.name ?? id}`}
                      disabled={isSaving}
                      onClick={() =>
                        setSelectedTagIds((prev) => prev.filter((item) => item !== id))
                      }
                      className="rounded p-0.5 hover:opacity-75 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          ) : null}

          {tags.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => {
                const checked = selectedTagIds.includes(tag.id);
                return (
                  <label
                    key={tag.id}
                    className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1 text-xs dark:border-zinc-800 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={isSaving}
                      onChange={() => toggleSelection(tag.id, selectedTagIds, setSelectedTagIds)}
                    />
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: tag.color ?? '#4f46e5' }}
                    />
                    <span>#{tag.name}</span>
                  </label>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              No tags yet. Create tags on the Tags page.
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save changes' : 'Create task'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
