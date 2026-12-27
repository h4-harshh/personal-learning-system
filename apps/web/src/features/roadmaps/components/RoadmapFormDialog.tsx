import type {
  CreateRoadmapRequest,
  Roadmap,
  RoadmapStatus,
  UpdateRoadmapRequest,
} from '@pls/shared-types';
import { createRoadmapSchema, updateRoadmapSchema } from '@pls/shared-validation';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Dialog, Input, Select, Textarea, cn } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { PRESET_COLORS } from '../../folders/utils/folder-helpers';
import { useCreateRoadmap, useUpdateRoadmap } from '../hooks/useRoadmaps';

export interface RoadmapFormDialogProps {
  open: boolean;
  onClose: () => void;
  roadmap?: Roadmap | null;
}

export function RoadmapFormDialog({ open, onClose, roadmap }: RoadmapFormDialogProps) {
  const isEdit = Boolean(roadmap);
  const createMutation = useCreateRoadmap();
  const updateMutation = useUpdateRoadmap();
  const isSaving = createMutation.isPending || updateMutation.isPending;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<RoadmapStatus>('active');
  const [color, setColor] = useState('#4f46e5');
  const [titleError, setTitleError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitleError(undefined);
    setFormError(null);

    if (roadmap) {
      setTitle(roadmap.title);
      setDescription(roadmap.description ?? '');
      setCategory(roadmap.category ?? '');
      setStatus(roadmap.status);
      setColor(roadmap.color ?? '#4f46e5');
    } else {
      setTitle('');
      setDescription('');
      setCategory('');
      setStatus('active');
      setColor('#4f46e5');
    }
  }, [open, roadmap]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setTitleError(undefined);
    setFormError(null);

    if (isEdit && roadmap) {
      const payload: UpdateRoadmapRequest = {
        title: title.trim(),
        description: description.trim().length > 0 ? description.trim() : null,
        category: category.trim().length > 0 ? category.trim() : null,
        color: color.trim().length > 0 ? color.trim() : null,
        status,
      };
      const parsed = updateRoadmapSchema.safeParse(payload);
      if (!parsed.success) {
        setTitleError(parsed.error.flatten().fieldErrors.title?.[0]);
        return;
      }

      try {
        await updateMutation.mutateAsync({ id: roadmap.id, input: parsed.data });
        onClose();
      } catch (err) {
        setFormError(getErrorMessage(err, 'Failed to update roadmap'));
      }
      return;
    }

    const createPayload: CreateRoadmapRequest = {
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      ...(category.trim().length > 0 ? { category: category.trim() } : {}),
      ...(color.trim().length > 0 ? { color: color.trim() } : {}),
      status,
    };
    const parsed = createRoadmapSchema.safeParse(createPayload);
    if (!parsed.success) {
      setTitleError(parsed.error.flatten().fieldErrors.title?.[0]);
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to create roadmap'));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Roadmap' : 'Create Roadmap'}
      description={
        isEdit
          ? 'Update roadmap details and status.'
          : 'Create a structured learning roadmap.'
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
          label="Roadmap title"
          required
          disabled={isSaving}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={titleError}
          placeholder="e.g. System Design Mastery"
        />

        <Textarea
          label="Description"
          disabled={isSaving}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What will you learn in this roadmap?"
          className="min-h-20"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Category"
            disabled={isSaving}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="e.g. Backend, DSA"
          />

          <Select
            label="Status"
            disabled={isSaving}
            value={status}
            onChange={(e) => setStatus(e.target.value as RoadmapStatus)}
            options={[
              { label: 'Active', value: 'active' },
              { label: 'Completed', value: 'completed' },
              { label: 'Archived', value: 'archived' },
            ]}
          />
        </div>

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
            {isEdit ? 'Save changes' : 'Create roadmap'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
