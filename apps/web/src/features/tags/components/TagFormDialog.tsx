import type { CreateTagRequest, Tag, UpdateTagRequest } from '@pls/shared-types';
import { createTagSchema, updateTagSchema } from '@pls/shared-validation';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Dialog, Input, cn } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { PRESET_COLORS } from '../../folders/utils/folder-helpers';
import { useCreateTag, useUpdateTag } from '../hooks/useTags';

export interface TagFormDialogProps {
  open: boolean;
  onClose: () => void;
  tag?: Tag | null;
}

export function TagFormDialog({ open, onClose, tag }: TagFormDialogProps) {
  const isEdit = Boolean(tag);
  const createMutation = useCreateTag();
  const updateMutation = useUpdateTag();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const [name, setName] = useState('');
  const [color, setColor] = useState<string>('#4f46e5');
  const [nameError, setNameError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setNameError(undefined);
    setFormError(null);
    if (tag) {
      setName(tag.name);
      setColor(tag.color ?? '#4f46e5');
    } else {
      setName('');
      setColor('#4f46e5');
    }
  }, [open, tag]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setNameError(undefined);
    setFormError(null);

    if (isEdit && tag) {
      const payload: UpdateTagRequest = {
        name: name.trim(),
        color: color.trim().length > 0 ? color.trim() : null,
      };
      const parsed = updateTagSchema.safeParse(payload);
      if (!parsed.success) {
        setNameError(parsed.error.flatten().fieldErrors.name?.[0]);
        return;
      }

      try {
        await updateMutation.mutateAsync({ id: tag.id, input: parsed.data });
        onClose();
      } catch (err) {
        setFormError(getErrorMessage(err, 'Failed to update tag'));
      }
      return;
    }

    const createPayload: CreateTagRequest = {
      name: name.trim(),
      ...(color.trim().length > 0 ? { color: color.trim() } : {}),
    };
    const parsed = createTagSchema.safeParse(createPayload);
    if (!parsed.success) {
      setNameError(parsed.error.flatten().fieldErrors.name?.[0]);
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to create tag'));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Tag' : 'Create Tag'}
      description={isEdit ? 'Update tag name or color.' : 'Create a tag to label tasks.'}
      className="max-w-sm"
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
          label="Tag name"
          required
          disabled={isSaving}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={nameError}
          placeholder="e.g. dsa"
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

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save changes' : 'Create tag'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
