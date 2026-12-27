import type { CreateFolderRequest, Folder, UpdateFolderRequest } from '@pls/shared-types';
import { createFolderSchema, updateFolderSchema } from '@pls/shared-validation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, Dialog, Input, Select, Textarea, cn } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { useCreateFolder, useUpdateFolder } from '../hooks/useFolders';
import {
  buildTreeFromFolders,
  flattenFolderTree,
  FOLDER_ICON_OPTIONS,
  getDescendantIds,
  PRESET_COLORS,
} from '../utils/folder-helpers';

export interface FolderFormDialogProps {
  open: boolean;
  onClose: () => void;
  folder?: Folder | null;
  defaultParentId?: string | null;
  allFolders: Folder[];
}

export function FolderFormDialog({
  open,
  onClose,
  folder,
  defaultParentId = null,
  allFolders,
}: FolderFormDialogProps) {
  const isEdit = Boolean(folder);
  const createMutation = useCreateFolder();
  const updateMutation = useUpdateFolder();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string>('');
  const [color, setColor] = useState<string>('#4f46e5');
  const [icon, setIcon] = useState<string>('folder');
  const [nameError, setNameError] = useState<string | undefined>();
  const [parentError, setParentError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const excludedParentIds = useMemo(() => {
    if (!folder) return new Set<string>();
    return getDescendantIds(allFolders, folder.id);
  }, [allFolders, folder]);

  const parentOptions = useMemo(() => {
    const tree = buildTreeFromFolders(allFolders);
    const flat = flattenFolderTree(tree);
    return flat
      .filter(({ folder: f }) => !excludedParentIds.has(f.id))
      .map(({ folder: f, depth }) => ({
        value: f.id,
        label: `${'— '.repeat(depth)}${f.name}`,
      }));
  }, [allFolders, excludedParentIds]);

  useEffect(() => {
    if (!open) return;
    setNameError(undefined);
    setParentError(undefined);
    setFormError(null);

    if (folder) {
      setName(folder.name);
      setDescription(folder.description ?? '');
      setParentId(folder.parentId ?? '');
      setColor(folder.color ?? '#4f46e5');
      setIcon(folder.icon ?? 'folder');
    } else {
      setName('');
      setDescription('');
      setParentId(defaultParentId ?? '');
      setColor('#4f46e5');
      setIcon('folder');
    }
  }, [open, folder, defaultParentId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setNameError(undefined);
    setParentError(undefined);
    setFormError(null);

    const resolvedParentId = parentId.trim().length > 0 ? parentId.trim() : null;
    if (folder && resolvedParentId && excludedParentIds.has(resolvedParentId)) {
      setParentError('Cannot select this folder or its descendants as parent');
      return;
    }

    if (isEdit && folder) {
      const payload: UpdateFolderRequest = {
        name: name.trim(),
        description: description.trim().length > 0 ? description.trim() : null,
        parentId: resolvedParentId,
        color: color.trim().length > 0 ? color.trim() : null,
        icon: icon.trim().length > 0 ? icon.trim() : null,
      };

      const parsed = updateFolderSchema.safeParse(payload);
      if (!parsed.success) {
        const errs = parsed.error.flatten().fieldErrors;
        setNameError(errs.name?.[0]);
        setParentError(errs.parentId?.[0]);
        return;
      }

      try {
        await updateMutation.mutateAsync({ id: folder.id, input: parsed.data });
        onClose();
      } catch (err) {
        setFormError(getErrorMessage(err, 'Failed to update folder'));
      }
      return;
    }

    const createPayload: CreateFolderRequest = {
      name: name.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      parentId: resolvedParentId,
      ...(color.trim().length > 0 ? { color: color.trim() } : {}),
      ...(icon.trim().length > 0 ? { icon: icon.trim() } : {}),
    };

    const parsed = createFolderSchema.safeParse(createPayload);
    if (!parsed.success) {
      const errs = parsed.error.flatten().fieldErrors;
      setNameError(errs.name?.[0]);
      setParentError(errs.parentId?.[0]);
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to create folder'));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Folder' : 'Create Folder'}
      description={
        isEdit
          ? 'Update folder details and hierarchy placement.'
          : 'Organize your tasks into folders and subfolders.'
      }
      className="max-w-md"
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
          label="Folder name"
          required
          disabled={isSaving}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={nameError}
          placeholder="e.g. System Design"
        />

        <Textarea
          label="Description"
          disabled={isSaving}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Optional description..."
          className="min-h-16"
        />

        <Select
          label="Parent folder"
          disabled={isSaving}
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          error={parentError}
          options={[{ value: '', label: 'None (Top-level folder)' }, ...parentOptions]}
        />

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
            Color
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_COLORS.map((preset) => (
              <button
                key={preset}
                type="button"
                aria-label={`Select color ${preset}`}
                onClick={() => setColor(preset)}
                className={cn(
                  'h-6 w-6 rounded-full border-2 transition-transform cursor-pointer',
                  color === preset
                    ? 'scale-110 border-zinc-900 dark:border-white'
                    : 'border-transparent hover:scale-105',
                )}
                style={{ backgroundColor: preset }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">Icon</span>
          <div className="flex flex-wrap gap-1.5">
            {FOLDER_ICON_OPTIONS.map((opt) => {
              const IconComp = opt.icon;
              const selected = icon === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setIcon(opt.value)}
                  aria-label={`Select icon ${opt.label}`}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                    selected
                      ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-300'
                      : 'border-zinc-200 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/70',
                  )}
                >
                  <IconComp className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save changes' : 'Create folder'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
