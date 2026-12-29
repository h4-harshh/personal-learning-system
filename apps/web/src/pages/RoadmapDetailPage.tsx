import type { RoadmapNodeStatus, RoadmapNodeTree } from '@pls/shared-types';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import { ExportMenuButton } from '../features/import-export/components/ExportMenuButton';
import { ImportPlanDialog } from '../features/import-export/components/ImportPlanDialog';
import { useCreateRevisionSchedule } from '../features/revisions/hooks/useRevisions';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  Select,
  cn,
} from '../components/ui';
import { RoadmapFormDialog } from '../features/roadmaps/components/RoadmapFormDialog';
import { RoadmapNodeFormDialog } from '../features/roadmaps/components/RoadmapNodeFormDialog';
import {
  useDeleteRoadmapNode,
  useLinkTaskToNode,
  useMoveRoadmapNode,
  useRoadmapDetail,
  useRoadmapNodeTasks,
  useRoadmapNodesTree,
  useUnlinkTaskFromNode,
  useUpdateRoadmapNode,
} from '../features/roadmaps/hooks/useRoadmaps';
import {
  calculateNodeSubtreeProgress,
  calculateRoadmapProgress,
  findSiblings,
  flattenRoadmapTree,
  getNodeAncestors,
} from '../features/roadmaps/utils/roadmap-helpers';
import { PriorityBadge } from '../features/tasks/components/TaskBadge';
import { TaskFormDialog } from '../features/tasks/components/TaskFormDialog';
import { useTaskTaxonomy, useTasksList, useUpdateTask } from '../features/tasks/hooks/useTasks';
import { getErrorMessage } from '../lib/error';

function TopicTreeItem({
  node,
  depth,
  siblingsCount,
  siblingIndex,
  selectedNodeId,
  expandedIds,
  onSelect,
  onToggleExpand,
  onToggleComplete,
  onMoveUp,
  onMoveDown,
  onAddSubtopic,
  onEdit,
  onDelete,
}: {
  node: RoadmapNodeTree;
  depth: number;
  siblingsCount: number;
  siblingIndex: number;
  selectedNodeId: string | null;
  expandedIds: Set<string>;
  onSelect: (id: string) => void;
  onToggleExpand: (id: string) => void;
  onToggleComplete: (node: RoadmapNodeTree) => void;
  onMoveUp: (node: RoadmapNodeTree) => void;
  onMoveDown: (node: RoadmapNodeTree) => void;
  onAddSubtopic: (parentId: string) => void;
  onEdit: (node: RoadmapNodeTree) => void;
  onDelete: (node: RoadmapNodeTree) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedNodeId === node.id;
  const isCompleted = node.status === 'completed';
  const subtreeStats = calculateNodeSubtreeProgress(node);

  return (
    <div className="space-y-1">
      <div
        className={cn(
          'flex flex-col gap-2 rounded-xl border px-3 py-2.5 transition-colors sm:flex-row sm:items-center sm:justify-between',
          isSelected
            ? 'border-indigo-500 bg-indigo-50/50 dark:border-indigo-400 dark:bg-indigo-500/10'
            : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/70 dark:hover:border-zinc-700',
        )}
        style={{ marginLeft: `${Math.min(depth, 6) * 18}px` }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(node.id)}
              aria-label={isExpanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </button>
          ) : (
            <span className="h-6 w-6 shrink-0" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => onToggleComplete(node)}
            aria-label={isCompleted ? `Mark ${node.title} incomplete` : `Mark ${node.title} complete`}
            className={cn(
              'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors cursor-pointer',
              isCompleted
                ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500'
                : 'border-zinc-300 bg-white hover:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950',
            )}
          >
            {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
          </button>

          <button
            type="button"
            onClick={() => onSelect(node.id)}
            className={cn(
              'truncate text-left text-sm font-medium cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400',
              isCompleted
                ? 'text-zinc-400 line-through dark:text-zinc-500'
                : 'text-zinc-900 dark:text-zinc-100',
            )}
          >
            {node.title}
          </button>

          <Badge variant="outline" className="text-[10px] capitalize">
            {node.type}
          </Badge>

          {hasChildren ? (
            <Badge variant="secondary" className="text-[10px]">
              {subtreeStats.completed}/{subtreeStats.total}
            </Badge>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center gap-1 pl-8 sm:pl-0">
          <Button
            variant="ghost"
            size="icon"
            disabled={siblingIndex <= 0}
            onClick={() => onMoveUp(node)}
            aria-label={`Move ${node.title} up`}
            className="h-7 w-7"
          >
            <ArrowUp className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            disabled={siblingIndex >= siblingsCount - 1}
            onClick={() => onMoveDown(node)}
            aria-label={`Move ${node.title} down`}
            className="h-7 w-7"
          >
            <ArrowDown className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onAddSubtopic(node.id)}
            aria-label={`Add subtopic to ${node.title}`}
            className="h-7 w-7"
          >
            <Plus className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(node)}
            aria-label={`Edit ${node.title}`}
            className="h-7 w-7"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(node)}
            aria-label={`Delete ${node.title}`}
            className="h-7 w-7 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {hasChildren && isExpanded ? (
        <div className="space-y-1">
          {node.children.map((child, idx) => (
            <TopicTreeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              siblingsCount={node.children.length}
              siblingIndex={idx}
              selectedNodeId={selectedNodeId}
              expandedIds={expandedIds}
              onSelect={onSelect}
              onToggleExpand={onToggleExpand}
              onToggleComplete={onToggleComplete}
              onMoveUp={onMoveUp}
              onMoveDown={onMoveDown}
              onAddSubtopic={onAddSubtopic}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function RoadmapDetailPage() {
  const { roadmapId = '' } = useParams<{ roadmapId: string }>();

  const roadmapQuery = useRoadmapDetail(roadmapId);
  const nodesQuery = useRoadmapNodesTree(roadmapId);
  const updateNode = useUpdateRoadmapNode(roadmapId);
  const moveNode = useMoveRoadmapNode(roadmapId);
  const deleteNode = useDeleteRoadmapNode(roadmapId);
  const linkTask = useLinkTaskToNode();
  const unlinkTask = useUnlinkTaskFromNode();
  const updateTask = useUpdateTask();
  const createRevision = useCreateRevisionSchedule();

  const { folders, tags } = useTaskTaxonomy();
  const allTasksQuery = useTasksList({ page: 1, limit: 50, sortBy: 'createdAt', sortOrder: 'desc' });

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [roadmapEditOpen, setRoadmapEditOpen] = useState(false);
  const [nodeFormOpen, setNodeFormOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<RoadmapNodeTree | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);
  const [deletingNode, setDeletingNode] = useState<RoadmapNodeTree | null>(null);
  const [taskFormOpen, setTaskFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [taskToLinkId, setTaskToLinkId] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [revisionStatusMsg, setRevisionStatusMsg] = useState<string | null>(null);

  const tree = useMemo(() => nodesQuery.data ?? [], [nodesQuery.data]);
  const flatNodes = useMemo(() => flattenRoadmapTree(tree), [tree]);
  const progress = useMemo(() => calculateRoadmapProgress(tree), [tree]);

  const activeSelectedId = useMemo(() => {
    if (selectedNodeId && flatNodes.some(({ node }) => node.id === selectedNodeId)) {
      return selectedNodeId;
    }
    return flatNodes[0]?.node.id ?? null;
  }, [selectedNodeId, flatNodes]);

  const selectedNode = useMemo(
    () => flatNodes.find(({ node }) => node.id === activeSelectedId)?.node ?? null,
    [flatNodes, activeSelectedId],
  );

  const nodeTasksQuery = useRoadmapNodeTasks(activeSelectedId);

  const expandedIds = useMemo(() => {
    const expanded = new Set<string>();
    for (const { node } of flatNodes) {
      if (!collapsedIds.has(node.id)) {
        expanded.add(node.id);
      }
    }
    return expanded;
  }, [flatNodes, collapsedIds]);

  const availableTasksToLink = useMemo(() => {
    const linkedIds = new Set((nodeTasksQuery.data ?? []).map((t) => t.id));
    return (allTasksQuery.data?.items ?? []).filter((t) => !linkedIds.has(t.id));
  }, [allTasksQuery.data, nodeTasksQuery.data]);

  function handleToggleExpand(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleMoveSibling(node: RoadmapNodeTree, delta: -1 | 1) {
    setActionError(null);
    const siblings = findSiblings(tree, node.parentId);
    const idx = siblings.findIndex((s) => s.id === node.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= siblings.length) return;

    const targetSibling = siblings[targetIdx]!;
    try {
      await moveNode.mutateAsync({
        nodeId: node.id,
        input: { parentId: node.parentId, position: targetIdx },
      });
      await moveNode.mutateAsync({
        nodeId: targetSibling.id,
        input: { parentId: targetSibling.parentId, position: idx },
      });
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to reorder topic'));
    }
  }

  async function handleToggleComplete(node: RoadmapNodeTree) {
    setActionError(null);
    const nextStatus: RoadmapNodeStatus =
      node.status === 'completed' ? 'not_started' : 'completed';
    try {
      await updateNode.mutateAsync({ nodeId: node.id, input: { status: nextStatus } });
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to update topic status'));
    }
  }

  async function handleConfirmDeleteNode() {
    if (!deletingNode) return;
    setActionError(null);
    try {
      await deleteNode.mutateAsync(deletingNode.id);
      if (selectedNodeId === deletingNode.id) {
        setSelectedNodeId(null);
      }
      setDeletingNode(null);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete topic'));
    }
  }

  async function handleLinkExistingTask() {
    if (!selectedNode || !taskToLinkId) return;
    setActionError(null);
    try {
      await linkTask.mutateAsync({ taskId: taskToLinkId, nodeId: selectedNode.id });
      setTaskToLinkId('');
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to link task'));
    }
  }

  if (roadmapQuery.isLoading || nodesQuery.isLoading) {
    return (
      <PageContainer title="Roadmap" description="Loading roadmap...">
        <LoadingState label="Loading roadmap..." />
      </PageContainer>
    );
  }

  if (roadmapQuery.isError || !roadmapQuery.data) {
    return (
      <PageContainer title="Roadmap" description="Unable to load roadmap">
        <ErrorState
          message={getErrorMessage(roadmapQuery.error, 'Roadmap not found')}
          onRetry={() => void roadmapQuery.refetch()}
        />
      </PageContainer>
    );
  }

  const roadmap = roadmapQuery.data;
  const selectedAncestors = selectedNode ? getNodeAncestors(tree, selectedNode.id) : [];
  const selectedStats = selectedNode ? calculateNodeSubtreeProgress(selectedNode) : null;

  return (
    <PageContainer
      title={roadmap.title}
      description={roadmap.description ?? 'Organize topics and track learning progress.'}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import</span>
          </Button>
          <ExportMenuButton dataType="roadmaps" />
          <Button variant="outline" size="sm" onClick={() => setRoadmapEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" />
            <span>Edit Roadmap</span>
          </Button>
          <Button
            onClick={() => {
              setEditingNode(null);
              setDefaultParentId(null);
              setNodeFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Topic</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Breadcrumbs
            items={[{ label: 'Roadmaps', to: '/roadmaps' }, { label: roadmap.title }]}
          />
          <div className="flex items-center gap-2">
            <Badge variant={roadmap.status === 'completed' ? 'success' : 'secondary'}>
              {roadmap.status}
            </Badge>
            {roadmap.category ? <Badge variant="outline">{roadmap.category}</Badge> : null}
          </div>
        </div>

        {/* Overall Progress */}
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle>Overall Progress</CardTitle>
              <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                {progress.percentage}%
              </span>
            </div>
            <CardDescription>
              {progress.completed} of {progress.total} topics completed
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all dark:bg-indigo-500"
                style={{ width: `${progress.percentage}%` }}
              />
            </div>
          </CardContent>
        </Card>

        {actionError ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
          >
            {actionError}
          </div>
        ) : null}

        {/* Tree + Detail Split */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2 lg:col-span-7">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Topics
            </h3>
            {nodesQuery.isError ? (
              <ErrorState
                message={getErrorMessage(nodesQuery.error, 'Failed to load topics')}
                onRetry={() => void nodesQuery.refetch()}
              />
            ) : tree.length === 0 ? (
              <EmptyState
                title="No topics yet"
                description="Add a root topic to start building this learning roadmap."
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingNode(null);
                      setDefaultParentId(null);
                      setNodeFormOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Topic</span>
                  </Button>
                }
              />
            ) : (
              <div className="space-y-1.5">
                {tree.map((node, idx) => (
                  <TopicTreeItem
                    key={node.id}
                    node={node}
                    depth={0}
                    siblingsCount={tree.length}
                    siblingIndex={idx}
                    selectedNodeId={activeSelectedId}
                    expandedIds={expandedIds}
                    onSelect={(id) => setSelectedNodeId(id)}
                    onToggleExpand={handleToggleExpand}
                    onToggleComplete={(n) => void handleToggleComplete(n)}
                    onMoveUp={(n) => void handleMoveSibling(n, -1)}
                    onMoveDown={(n) => void handleMoveSibling(n, 1)}
                    onAddSubtopic={(parentId) => {
                      setEditingNode(null);
                      setDefaultParentId(parentId);
                      setNodeFormOpen(true);
                    }}
                    onEdit={(n) => {
                      setEditingNode(n);
                      setDefaultParentId(null);
                      setNodeFormOpen(true);
                    }}
                    onDelete={(n) => setDeletingNode(n)}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Topic Detail Panel */}
          <div className="lg:col-span-5">
            {selectedNode ? (
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <Breadcrumbs
                        items={selectedAncestors.map((a) => ({ label: a.title }))}
                      />
                      <CardTitle className="text-base">{selectedNode.title}</CardTitle>
                    </div>
                    <Badge variant="outline" className="capitalize">
                      {selectedNode.type}
                    </Badge>
                  </div>
                  {selectedNode.description ? (
                    <CardDescription>{selectedNode.description}</CardDescription>
                  ) : null}
                </CardHeader>

                <CardContent className="space-y-5">
                  <div className="grid grid-cols-2 gap-3">
                    <Select
                      label="Topic status"
                      value={selectedNode.status}
                      onChange={(e) =>
                        void updateNode.mutateAsync({
                          nodeId: selectedNode.id,
                          input: { status: e.target.value as RoadmapNodeStatus },
                        })
                      }
                      options={[
                        { label: 'Not started', value: 'not_started' },
                        { label: 'In progress', value: 'in_progress' },
                        { label: 'Completed', value: 'completed' },
                        { label: 'Skipped', value: 'skipped' },
                      ]}
                    />

                    {selectedStats ? (
                      <div className="flex flex-col justify-end rounded-lg border border-zinc-200 px-3 py-1.5 dark:border-zinc-800">
                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Topic Progress
                        </span>
                        <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {selectedStats.completed}/{selectedStats.total} ({selectedStats.percentage}%)
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      loading={createRevision.isPending}
                      onClick={() => {
                        setRevisionStatusMsg(null);
                        void createRevision
                          .mutateAsync({ roadmapNodeId: selectedNode.id })
                          .then(() => {
                            setRevisionStatusMsg('Revision schedule started (Day 1).');
                          })
                          .catch((err) => {
                            setRevisionStatusMsg(
                              getErrorMessage(err, 'Could not schedule revision'),
                            );
                          });
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Schedule Revision</span>
                    </Button>
                    {revisionStatusMsg ? (
                      <span className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
                        {revisionStatusMsg}
                      </span>
                    ) : null}
                  </div>

                  {selectedNode.children.length > 0 ? (
                    <div className="space-y-1.5">
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Subtopics ({selectedNode.children.length})
                      </h4>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedNode.children.map((child) => (
                          <button
                            key={child.id}
                            type="button"
                            onClick={() => setSelectedNodeId(child.id)}
                            className="rounded-md border border-zinc-200 px-2 py-1 text-xs hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800 cursor-pointer"
                          >
                            {child.title}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {/* Linked Tasks */}
                  <div className="space-y-2.5 border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                        Linked Tasks
                      </h4>
                      <Button size="sm" variant="outline" onClick={() => setTaskFormOpen(true)}>
                        <Plus className="h-3.5 w-3.5" />
                        <span>New Task</span>
                      </Button>
                    </div>

                    {nodeTasksQuery.isLoading ? (
                      <LoadingState label="Loading linked tasks..." className="py-4" />
                    ) : (nodeTasksQuery.data?.length ?? 0) === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        No tasks linked to this topic yet.
                      </p>
                    ) : (
                      <ul className="space-y-1.5">
                        {nodeTasksQuery.data?.map((task) => {
                          const done = task.status === 'completed';
                          return (
                            <li
                              key={task.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-zinc-200/70 px-2.5 py-2 text-xs dark:border-zinc-800/70"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <button
                                  type="button"
                                  aria-label={
                                    done ? `Reopen ${task.title}` : `Complete ${task.title}`
                                  }
                                  onClick={() =>
                                    void updateTask.mutateAsync({
                                      id: task.id,
                                      input: { status: done ? 'todo' : 'completed' },
                                    })
                                  }
                                  className={cn(
                                    'flex h-4 w-4 shrink-0 items-center justify-center rounded border cursor-pointer',
                                    done
                                      ? 'border-emerald-600 bg-emerald-600 text-white'
                                      : 'border-zinc-300 dark:border-zinc-700',
                                  )}
                                >
                                  {done ? <Check className="h-3 w-3" /> : null}
                                </button>
                                <Link
                                  to="/tasks"
                                  className={cn(
                                    'truncate font-medium hover:text-indigo-600',
                                    done ? 'text-zinc-400 line-through' : '',
                                  )}
                                >
                                  {task.title}
                                </Link>
                              </div>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <PriorityBadge priority={task.priority} />
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    void unlinkTask.mutateAsync({
                                      taskId: task.id,
                                      nodeId: selectedNode.id,
                                    })
                                  }
                                  aria-label={`Unlink ${task.title}`}
                                  className="h-6 w-6 text-zinc-400 hover:text-red-600"
                                >
                                  <Unlink className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}

                    {/* Link Existing Task */}
                    {availableTasksToLink.length > 0 ? (
                      <div className="flex items-end gap-2 pt-1">
                        <div className="flex-1">
                          <Select
                            aria-label="Select task to link"
                            value={taskToLinkId}
                            onChange={(e) => setTaskToLinkId(e.target.value)}
                            options={[
                              { value: '', label: 'Link existing task...' },
                              ...availableTasksToLink.map((t) => ({
                                value: t.id,
                                label: t.title,
                              })),
                            ]}
                          />
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!taskToLinkId || linkTask.isPending}
                          onClick={() => void handleLinkExistingTask()}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          <span>Link</span>
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="pt-6">
                  <EmptyState
                    title="Select a topic"
                    description="Click any topic in the roadmap tree to view its details, progress, and linked tasks."
                  />
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      </div>

      <RoadmapFormDialog
        open={roadmapEditOpen}
        onClose={() => setRoadmapEditOpen(false)}
        roadmap={roadmap}
      />

      <RoadmapNodeFormDialog
        open={nodeFormOpen}
        onClose={() => {
          setNodeFormOpen(false);
          setEditingNode(null);
          setDefaultParentId(null);
        }}
        roadmapId={roadmapId}
        tree={tree}
        node={editingNode}
        defaultParentId={defaultParentId}
      />

      <TaskFormDialog
        open={taskFormOpen}
        onClose={() => setTaskFormOpen(false)}
        defaultRoadmapNodeIds={selectedNode ? [selectedNode.id] : []}
        folders={folders}
        tags={tags}
      />

      <ConfirmDialog
        open={Boolean(deletingNode)}
        onClose={() => setDeletingNode(null)}
        onConfirm={() => void handleConfirmDeleteNode()}
        title="Delete topic"
        description={`Delete "${deletingNode?.title ?? ''}" and any subtopics? Linked tasks will remain intact.`}
        confirmLabel="Delete"
        loading={deleteNode.isPending}
      />

      <ImportPlanDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </PageContainer>
  );
}
