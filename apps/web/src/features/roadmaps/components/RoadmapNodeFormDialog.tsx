import type {
  CreateRoadmapNodeRequest,
  RoadmapNodeStatus,
  RoadmapNodeTree,
  RoadmapNodeType,
  UpdateRoadmapNodeRequest,
} from '@pls/shared-types';
import {
  createRoadmapNodeSchema,
  updateRoadmapNodeSchema,
} from '@pls/shared-validation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, Dialog, Input, Select, Textarea } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import {
  useCreateRoadmapNode,
  useMoveRoadmapNode,
  useUpdateRoadmapNode,
} from '../hooks/useRoadmaps';
import {
  findSiblings,
  flattenRoadmapTree,
  getDescendantNodeIds,
} from '../utils/roadmap-helpers';

export interface RoadmapNodeFormDialogProps {
  open: boolean;
  onClose: () => void;
  roadmapId: string;
  tree: RoadmapNodeTree[];
  node?: RoadmapNodeTree | null;
  defaultParentId?: string | null;
}

export function RoadmapNodeFormDialog({
  open,
  onClose,
  roadmapId,
  tree,
  node,
  defaultParentId = null,
}: RoadmapNodeFormDialogProps) {
  const isEdit = Boolean(node);
  const createMutation = useCreateRoadmapNode(roadmapId);
  const updateMutation = useUpdateRoadmapNode(roadmapId);
  const moveMutation = useMoveRoadmapNode(roadmapId);
  const isSaving =
    createMutation.isPending || updateMutation.isPending || moveMutation.isPending;

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState('');
  const [type, setType] = useState<RoadmapNodeType>('topic');
  const [status, setStatus] = useState<RoadmapNodeStatus>('not_started');
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [titleError, setTitleError] = useState<string | undefined>();
  const [parentError, setParentError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);

  const excludedParentIds = useMemo(() => {
    if (!node) return new Set<string>();
    return getDescendantNodeIds(tree, node.id);
  }, [tree, node]);

  const parentOptions = useMemo(() => {
    return flattenRoadmapTree(tree)
      .filter(({ node: candidate }) => !excludedParentIds.has(candidate.id))
      .map(({ node: candidate, depth }) => ({
        value: candidate.id,
        label: `${'— '.repeat(depth)}${candidate.title}`,
      }));
  }, [tree, excludedParentIds]);

  useEffect(() => {
    if (!open) return;
    setTitleError(undefined);
    setParentError(undefined);
    setFormError(null);

    if (node) {
      setTitle(node.title);
      setDescription(node.description ?? '');
      setParentId(node.parentId ?? '');
      setType(node.type);
      setStatus(node.status);
      setEstimatedMinutes(
        node.estimatedDurationMinutes !== null ? String(node.estimatedDurationMinutes) : '',
      );
    } else {
      setTitle('');
      setDescription('');
      setParentId(defaultParentId ?? '');
      setType(defaultParentId ? 'subtopic' : 'topic');
      setStatus('not_started');
      setEstimatedMinutes('');
    }
  }, [open, node, defaultParentId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;

    setTitleError(undefined);
    setParentError(undefined);
    setFormError(null);

    const resolvedParentId = parentId.trim().length > 0 ? parentId.trim() : null;
    if (node && resolvedParentId && excludedParentIds.has(resolvedParentId)) {
      setParentError('Cannot move a topic into itself or its descendants');
      return;
    }

    const parsedDuration =
      estimatedMinutes.trim().length > 0 ? Number(estimatedMinutes) : null;

    if (isEdit && node) {
      const payload: UpdateRoadmapNodeRequest = {
        title: title.trim(),
        description: description.trim().length > 0 ? description.trim() : null,
        type,
        status,
        estimatedDurationMinutes: parsedDuration,
      };
      const parsed = updateRoadmapNodeSchema.safeParse(payload);
      if (!parsed.success) {
        setTitleError(parsed.error.flatten().fieldErrors.title?.[0]);
        return;
      }

      try {
        await updateMutation.mutateAsync({ nodeId: node.id, input: parsed.data });
        if (resolvedParentId !== node.parentId) {
          const targetSiblings = findSiblings(tree, resolvedParentId);
          await moveMutation.mutateAsync({
            nodeId: node.id,
            input: {
              parentId: resolvedParentId,
              position: targetSiblings.length,
            },
          });
        }
        onClose();
      } catch (err) {
        setFormError(getErrorMessage(err, 'Failed to update topic'));
      }
      return;
    }

    const siblings = findSiblings(tree, resolvedParentId);
    const createPayload: CreateRoadmapNodeRequest = {
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      parentId: resolvedParentId,
      type,
      status,
      position: siblings.length,
      estimatedDurationMinutes: parsedDuration,
    };
    const parsed = createRoadmapNodeSchema.safeParse(createPayload);
    if (!parsed.success) {
      setTitleError(parsed.error.flatten().fieldErrors.title?.[0]);
      return;
    }

    try {
      await createMutation.mutateAsync(parsed.data);
      onClose();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Failed to create topic'));
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit Topic' : 'Add Topic'}
      description={
        isEdit
          ? 'Update topic details, status, or parent.'
          : 'Add a topic or subtopic to this roadmap.'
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
          label="Topic title"
          required
          disabled={isSaving}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          error={titleError}
          placeholder="e.g. Consistent Hashing"
        />

        <Textarea
          label="Description"
          disabled={isSaving}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Key concepts, resources, or notes..."
          className="min-h-16"
        />

        <Select
          label="Parent topic"
          disabled={isSaving}
          value={parentId}
          onChange={(e) => setParentId(e.target.value)}
          error={parentError}
          options={[{ value: '', label: 'None (Root topic)' }, ...parentOptions]}
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Select
            label="Type"
            disabled={isSaving}
            value={type}
            onChange={(e) => setType(e.target.value as RoadmapNodeType)}
            options={[
              { label: 'Section', value: 'section' },
              { label: 'Topic', value: 'topic' },
              { label: 'Subtopic', value: 'subtopic' },
            ]}
          />

          <Select
            label="Status"
            disabled={isSaving}
            value={status}
            onChange={(e) => setStatus(e.target.value as RoadmapNodeStatus)}
            options={[
              { label: 'Not started', value: 'not_started' },
              { label: 'In progress', value: 'in_progress' },
              { label: 'Completed', value: 'completed' },
              { label: 'Skipped', value: 'skipped' },
            ]}
          />

          <Input
            label="Est. min"
            type="number"
            min={0}
            disabled={isSaving}
            value={estimatedMinutes}
            onChange={(e) => setEstimatedMinutes(e.target.value)}
            placeholder="45"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSaving}>
            Cancel
          </Button>
          <Button type="submit" loading={isSaving}>
            {isEdit ? 'Save changes' : 'Add topic'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
