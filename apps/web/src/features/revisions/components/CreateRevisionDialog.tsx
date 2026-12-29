import type { RevisionSourceType, RoadmapNodeTree } from '@pls/shared-types';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Button, Dialog, Select } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { useRoadmapsList, useRoadmapsNodeTrees } from '../../roadmaps/hooks/useRoadmaps';
import { useTasksList } from '../../tasks/hooks/useTasks';
import { useCreateRevisionSchedule } from '../hooks/useRevisions';

export interface CreateRevisionDialogProps {
  open: boolean;
  onClose: () => void;
}

function flattenNodes(
  nodes: RoadmapNodeTree[],
  roadmapTitle: string,
): { value: string; label: string }[] {
  const result: { value: string; label: string }[] = [];
  for (const node of nodes) {
    result.push({ value: node.id, label: `${roadmapTitle} — ${node.title}` });
    if (node.children.length > 0) {
      result.push(...flattenNodes(node.children, roadmapTitle));
    }
  }
  return result;
}

export function CreateRevisionDialog({ open, onClose }: CreateRevisionDialogProps) {
  const [sourceType, setSourceType] = useState<RevisionSourceType>('task');
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const tasksQuery = useTasksList({ page: 1, limit: 100, sortBy: 'createdAt', sortOrder: 'desc' });
  const roadmapsQuery = useRoadmapsList();
  const roadmaps = roadmapsQuery.data ?? [];
  const treeQueries = useRoadmapsNodeTrees(roadmaps.map((r) => r.id));

  const createMutation = useCreateRevisionSchedule();

  const taskOptions = useMemo(
    () => (tasksQuery.data?.items ?? []).map((t) => ({ value: t.id, label: t.title })),
    [tasksQuery.data?.items],
  );

  const nodeOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [];
    roadmaps.forEach((rm, idx) => {
      const tree = treeQueries[idx]?.data ?? [];
      opts.push(...flattenNodes(tree, rm.title));
    });
    return opts;
  }, [roadmaps, treeQueries]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSelectedId('');
  }, [open]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!selectedId) {
      setError('Please select an item to schedule.');
      return;
    }

    try {
      await createMutation.mutateAsync(
        sourceType === 'task' ? { taskId: selectedId } : { roadmapNodeId: selectedId },
      );
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to create revision schedule'));
    }
  }

  const options = sourceType === 'task' ? taskOptions : nodeOptions;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Schedule Revision"
      description="Start spaced-repetition reminders (1, 3, 7, 28, and 90 days)."
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
        <Select
          label="Source Type"
          value={sourceType}
          onChange={(e) => {
            setSourceType(e.target.value as RevisionSourceType);
            setSelectedId('');
          }}
          options={[
            { value: 'task', label: 'Task' },
            { value: 'roadmap_node', label: 'Roadmap Topic' },
          ]}
        />

        <Select
          label={sourceType === 'task' ? 'Select Task' : 'Select Roadmap Topic'}
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          options={[
            {
              value: '',
              label: options.length > 0 ? 'Choose an item...' : 'No items available',
            },
            ...options,
          ]}
        />

        {error ? (
          <p className="text-xs text-red-600 dark:text-red-400" role="alert">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={createMutation.isPending}>
            Start Schedule
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
