import type { Roadmap } from '@pls/shared-types';
import { Map as MapIcon, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from '../components/ui';
import { ExportMenuButton } from '../features/import-export/components/ExportMenuButton';
import { ImportPlanDialog } from '../features/import-export/components/ImportPlanDialog';
import { RoadmapFormDialog } from '../features/roadmaps/components/RoadmapFormDialog';
import {
  useDeleteRoadmap,
  useRoadmapsList,
  useRoadmapsNodeTrees,
} from '../features/roadmaps/hooks/useRoadmaps';
import { calculateRoadmapProgress } from '../features/roadmaps/utils/roadmap-helpers';
import { getErrorMessage } from '../lib/error';

export function RoadmapsPage() {
  const roadmapsQuery = useRoadmapsList();
  const deleteRoadmap = useDeleteRoadmap();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoadmap, setEditingRoadmap] = useState<Roadmap | null>(null);
  const [deletingRoadmap, setDeletingRoadmap] = useState<Roadmap | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const allRoadmaps = useMemo(() => roadmapsQuery.data ?? [], [roadmapsQuery.data]);
  const nodeTreeQueries = useRoadmapsNodeTrees(allRoadmaps.map((r) => r.id));

  const progressByRoadmapId = useMemo(() => {
    const map = new Map<string, { completed: number; total: number; percentage: number }>();
    allRoadmaps.forEach((roadmap, idx) => {
      const tree = nodeTreeQueries[idx]?.data;
      if (tree) {
        map.set(roadmap.id, calculateRoadmapProgress(tree));
      }
    });
    return map;
  }, [allRoadmaps, nodeTreeQueries]);

  const filteredRoadmaps = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allRoadmaps;
    return allRoadmaps.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.description?.toLowerCase().includes(q) ?? false) ||
        (r.category?.toLowerCase().includes(q) ?? false),
    );
  }, [allRoadmaps, search]);

  async function handleConfirmDelete() {
    if (!deletingRoadmap) return;
    setActionError(null);
    try {
      await deleteRoadmap.mutateAsync(deletingRoadmap.id);
      setDeletingRoadmap(null);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete roadmap'));
    }
  }

  return (
    <PageContainer
      title="Learning Roadmaps"
      description="Structure your learning paths, topics, and linked tasks."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{allRoadmaps.length} roadmaps</Badge>
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import</span>
          </Button>
          <ExportMenuButton dataType="roadmaps" />
          <Button
            onClick={() => {
              setEditingRoadmap(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Roadmap</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="max-w-sm">
          <Input
            aria-label="Search roadmaps"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search roadmaps..."
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>

        {actionError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            {actionError}
          </div>
        ) : null}

        {roadmapsQuery.isLoading ? (
          <LoadingState label="Loading roadmaps..." />
        ) : roadmapsQuery.isError ? (
          <ErrorState
            message={getErrorMessage(roadmapsQuery.error, 'Failed to load roadmaps')}
            onRetry={() => void roadmapsQuery.refetch()}
          />
        ) : filteredRoadmaps.length === 0 ? (
          <EmptyState
            icon={<MapIcon className="h-5 w-5" aria-hidden="true" />}
            title={search.trim() ? 'No matching roadmaps' : 'No roadmaps yet'}
            description={
              search.trim()
                ? 'Try a different search term.'
                : 'Create your first learning roadmap to organize topics and track progress.'
            }
            action={
              !search.trim() ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingRoadmap(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Roadmap</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredRoadmaps.map((roadmap) => {
              const stats = progressByRoadmapId.get(roadmap.id);
              return (
                <Card key={roadmap.id} className="flex flex-col justify-between">
                  <CardHeader className="flex flex-row items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: roadmap.color ?? '#4f46e5' }}
                        />
                        <Link
                          to={`/roadmaps/${roadmap.id}`}
                          className="truncate text-sm font-semibold text-zinc-900 hover:text-indigo-600 dark:text-zinc-100 dark:hover:text-indigo-400"
                        >
                          {roadmap.title}
                        </Link>
                      </div>
                      {roadmap.description ? (
                        <CardDescription className="line-clamp-2">
                          {roadmap.description}
                        </CardDescription>
                      ) : null}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          setEditingRoadmap(roadmap);
                          setFormOpen(true);
                        }}
                        aria-label={`Edit ${roadmap.title}`}
                        className="h-8 w-8"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletingRoadmap(roadmap)}
                        aria-label={`Delete ${roadmap.title}`}
                        className="h-8 w-8 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={roadmap.status === 'completed' ? 'success' : 'secondary'}>
                        {roadmap.status}
                      </Badge>
                      {roadmap.category ? (
                        <Badge variant="outline">{roadmap.category}</Badge>
                      ) : null}
                    </div>

                    {stats ? (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                          <span>
                            {stats.completed} / {stats.total} topics completed
                          </span>
                          <span className="font-medium text-zinc-900 dark:text-zinc-100">
                            {stats.percentage}%
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                            style={{ width: `${stats.percentage}%` }}
                          />
                        </div>
                      </div>
                    ) : null}

                    <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-400">
                      <span>Updated {new Date(roadmap.updatedAt).toLocaleDateString()}</span>
                      <Link
                        to={`/roadmaps/${roadmap.id}`}
                        className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400"
                      >
                        Open roadmap →
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <RoadmapFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingRoadmap(null);
        }}
        roadmap={editingRoadmap}
      />

      <ConfirmDialog
        open={Boolean(deletingRoadmap)}
        onClose={() => setDeletingRoadmap(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete roadmap"
        description={`Delete "${deletingRoadmap?.title ?? ''}"? All topics in this roadmap will be removed and unlinked from tasks without deleting any tasks.`}
        confirmLabel="Delete"
        loading={deleteRoadmap.isPending}
      />

      <ImportPlanDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </PageContainer>
  );
}
