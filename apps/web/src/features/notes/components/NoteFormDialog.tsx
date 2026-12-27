import type { CreateNoteRequest, Folder, Roadmap, Tag, Task } from '@pls/shared-types';
import { createNoteSchema } from '@pls/shared-validation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, Dialog, Input, Select, Textarea } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { useRoadmapsNodeTrees } from '../../roadmaps/hooks/useRoadmaps';
import { flattenRoadmapTree } from '../../roadmaps/utils/roadmap-helpers';
import { useCreateNote } from '../hooks/useNotes';

export interface NoteFormDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (noteId: string) => void;
  defaultTaskId?: string | null;
  defaultRoadmapNodeId?: string | null;
  tasks: Task[];
  roadmaps: Roadmap[];
  folders: Folder[];
  tags: Tag[];
}

export function NoteFormDialog({
  open,
  onClose,
  onCreated,
  defaultTaskId = null,
  defaultRoadmapNodeId = null,
  tasks,
  roadmaps,
  folders,
  tags,
}: NoteFormDialogProps) {
  const createMutation = useCreateNote();
  const isSaving = createMutation.isPending;

  const roadmapTrees = useRoadmapsNodeTrees(roadmaps.map((r) => r.id));

  const topicOptions = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [];
    roadmaps.forEach((rm, idx) => {
      const tree = roadmapTrees[idx]?.data;
      if (!tree) return;
      for (const { node, depth } of flattenRoadmapTree(tree)) {
        options.push({
          value: node.id,
          label: `${rm.title} / ${'— '.repeat(depth)}${node.title}`,
        });
      }
    });
    return options;
  }, [roadmaps, roadmapTrees]);

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [taskId, setTaskId] = useState('');
  const [roadmapNodeId, setRoadmapNodeId] = useState('');
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [titleError, setTitleError] = useState<string | undefined>();
  const [linkError, setLinkError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle('');
    setContent('');
    setTaskId(defaultTaskId ?? '');
    setRoadmapNodeId(defaultRoadmapNodeId ?? '');
    setSelectedFolderIds([]);
    setSelectedTagIds([]);
    setTitleError(undefined);
    setLinkError(undefined);
    setFormError(null);
  }, [open, defaultTaskId, defaultRoadmapNodeId]);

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

    setTitleError(undefined);
    setLinkError(undefined);
    setFormError(null);

    const payload: CreateNoteRequest = {
      title: title.trim(),
      content,
      taskId: taskId || null,
      roadmapNodeId: roadmapNodeId || null,
      folderIds: selectedFolderIds,
      tagIds: selectedTagIds,
    };

    const parsed = createNoteSchema.safeParse(payload);
    if (!parsed.success) {
      const errs = parsed.error.flatten();
      setTitleError(errs.fieldErrors.title?.[0]);
      setLinkError(errs.formErrors[0]);
      return;
    }

    try {
      const created = await createMutation.mutateAsync(parsed.data);
      onCreated?.(created.id);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to create note'));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Create Note"
      description="Link your Markdown note to a task, a roadmap topic, or both."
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
          label="Note title"
          required
          disabled={isSaving}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={titleError}
          placeholder="e.g. CAP Theorem Summary"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Select
            label="Linked task"
            disabled={isSaving}
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
            options={[
              { value: '', label: 'None' },
              ...tasks.map((t) => ({ value: t.id, label: t.title })),
            ]}
          />

          <Select
            label="Linked roadmap topic"
            disabled={isSaving}
            value={roadmapNodeId}
            onChange={(e) => setRoadmapNodeId(e.target.value)}
            options={[{ value: '', label: 'None' }, ...topicOptions]}
          />
        </div>

        {linkError ? (
          <p className="text-xs text-red-600 dark:text-red-400">{linkError}</p>
        ) : null}

        <Textarea
          label="Initial Markdown content"
          disabled={isSaving}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="# Key takeaways..."
        />

        {folders.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Folders
            </span>
            <div className="flex flex-wrap gap-2">
              {folders.map((folder) => (
                <label
                  key={folder.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1 text-xs dark:border-zinc-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedFolderIds.includes(folder.id)}
                    disabled={isSaving}
                    onChange={() =>
                      toggleSelection(folder.id, selectedFolderIds, setSelectedFolderIds)
                    }
                  />
                  <span>{folder.name}</span>
                </label>
              ))}
            </div>
          </div>
        ) : null}

        {tags.length > 0 ? (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Tags
            </span>
            <div className="flex flex-wrap gap-2">
              {tags.map((tag) => (
                <label
                  key={tag.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1 text-xs dark:border-zinc-800 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedTagIds.includes(tag.id)}
                    disabled={isSaving}
                    onChange={() => toggleSelection(tag.id, selectedTagIds, setSelectedTagIds)}
                  />
                  <span>#{tag.name}</span>
                </label>
              ))}
            </div>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            Create note
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
