import type { RoadmapNodeStatus, RoadmapNodeTree } from '@pls/shared-types';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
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

function formatMinutesLabel(minutes: number | null): string {
  if (minutes === null || minutes === undefined) return '—';
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function TopicTableRows({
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
  onScheduleRevision,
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
  onScheduleRevision: (node: RoadmapNodeTree) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isSelected = selectedNodeId === node.id;
  const isCompleted = node.status === 'completed';

  return (
    <Fragment>
      <tr
        className={cn(
          'border-t border-zinc-200/70 transition-colors dark:border-zinc-800/80',
          isSelected
            ? 'bg-indigo-50/60 dark:bg-indigo-500/10'
            : 'hover:bg-zinc-50/80 dark:hover:bg-zinc-800/40',
        )}
      >
        <td className="w-10 px-3 py-2.5 align-middle">
          <button
            type="button"
            onClick={() => onToggleComplete(node)}
            aria-label={isCompleted ? `Mark ${node.title} incomplete` : `Mark ${node.title} complete`}
            className={cn(
              'flex h-4 w-4 items-center justify-center rounded border transition-colors cursor-pointer',
              isCompleted
                ? 'border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500'
                : 'border-zinc-300 bg-white hover:border-indigo-500 dark:border-zinc-700 dark:bg-zinc-950',
            )}
          >
            {isCompleted ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
          </button>
        </td>

        <td className="px-3 py-2.5 align-middle">
          <div
            className="flex items-center gap-2"
            style={{ paddingLeft: `${Math.min(depth, 4) * 20}px` }}
          >
            {hasChildren ? (
              <button
                type="button"
                onClick={() => onToggleExpand(node.id)}
                aria-label={isExpanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
              >
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
              </button>
            ) : null}

            <button
              type="button"
              onClick={() => onSelect(node.id)}
              className={cn(
                'text-left text-sm font-medium cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400',
                isCompleted
                  ? 'text-zinc-400 line-through dark:text-zinc-500'
                  : 'text-zinc-900 dark:text-zinc-100',
              )}
            >
              {node.title}
            </button>

            <Badge
              variant={node.type === 'topic' ? 'secondary' : 'outline'}
              className="shrink-0 text-[10px] capitalize"
            >
              {node.type}
            </Badge>
          </div>
        </td>

        <td className="hidden w-20 px-3 py-2.5 text-center text-xs text-zinc-500 dark:text-zinc-400 sm:table-cell">
          {formatMinutesLabel(node.estimatedDurationMinutes)}
        </td>

        <td className="hidden w-16 px-2 py-2.5 text-center md:table-cell">
          <Link
            to="/notes"
            aria-label={`Notes for ${node.title}`}
            title="Open Notes"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <FileText className="h-3.5 w-3.5" />
          </Link>
        </td>

        <td className="hidden w-16 px-2 py-2.5 text-center md:table-cell">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onScheduleRevision(node)}
            aria-label={`Schedule revision for ${node.title}`}
            title="Schedule Revision"
            className="h-7 w-7 text-zinc-500 hover:text-violet-600 dark:text-zinc-400 dark:hover:text-violet-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </td>

        <td className="w-40 px-3 py-2.5 text-right align-middle">
          <div className="inline-flex items-center justify-end gap-0.5">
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
        </td>
      </tr>

      {hasChildren && isExpanded
        ? node.children.map((child, idx) => (
            <TopicTableRows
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
              onScheduleRevision={onScheduleRevision}
            />
          ))
        : null}
    </Fragment>
  );
}

function SectionAccordionCard({
  section,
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
  onScheduleRevision,
}: {
  section: RoadmapNodeTree;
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
  onScheduleRevision: (node: RoadmapNodeTree) => void;
}) {
  const isExpanded = expandedIds.has(section.id);
  const isSelected = selectedNodeId === section.id;
  const isCompleted = section.status === 'completed';
  const stats = calculateNodeSubtreeProgress(section);

  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-white dark:bg-zinc-900/70',
        isSelected
          ? 'border-indigo-500/80 dark:border-indigo-400/70'
          : 'border-zinc-200/80 dark:border-zinc-800/80',
      )}
    >
      {/* Section Header */}
      <div className="flex flex-col gap-3 bg-zinc-50/70 px-4 py-3 dark:bg-zinc-900 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleComplete(section)}
            aria-label={
              isCompleted ? `Mark ${section.title} incomplete` : `Mark ${section.title} complete`
            }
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
            onClick={() => onSelect(section.id)}
            className={cn(
              'truncate text-left text-base font-semibold cursor-pointer hover:text-indigo-600 dark:hover:text-indigo-400',
              isCompleted
                ? 'text-zinc-400 line-through dark:text-zinc-500'
                : 'text-zinc-900 dark:text-zinc-100',
            )}
          >
            {section.title}
          </button>

          <Badge variant="outline" className="shrink-0 text-[10px] capitalize">
            {section.type}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          {/* Progress bar + count */}
          <div className="flex items-center gap-2.5">
            <div className="h-1.5 w-28 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800 sm:w-36">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${stats.percentage}%` }}
              />
            </div>
            <span className="text-xs font-medium tabular-nums text-zinc-600 dark:text-zinc-300">
              {stats.completed} / {stats.total}
            </span>
          </div>

          <div className="flex items-center gap-0.5">
            <Button
              variant="ghost"
              size="icon"
              disabled={siblingIndex <= 0}
              onClick={() => onMoveUp(section)}
              aria-label={`Move ${section.title} up`}
              className="h-7 w-7"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              disabled={siblingIndex >= siblingsCount - 1}
              onClick={() => onMoveDown(section)}
              aria-label={`Move ${section.title} down`}
              className="h-7 w-7"
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onAddSubtopic(section.id)}
              aria-label={`Add subtopic to ${section.title}`}
              className="h-7 w-7"
            >
              <Plus className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onEdit(section)}
              aria-label={`Edit ${section.title}`}
              className="h-7 w-7"
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onDelete(section)}
              aria-label={`Delete ${section.title}`}
              className="h-7 w-7 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onToggleExpand(section.id)}
              aria-label={isExpanded ? `Collapse ${section.title}` : `Expand ${section.title}`}
              className="h-7 w-7"
            >
              {isExpanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronRight className="h-4 w-4" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Section Table */}
      {isExpanded ? (
        section.children.length === 0 ? (
          <div className="border-t border-zinc-200/70 px-4 py-3 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
            No topics in this section yet. Click <strong>+</strong> to add one.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-t border-zinc-200/70 bg-zinc-50/40 text-[11px] font-medium uppercase tracking-wider text-zinc-500 dark:border-zinc-800/80 dark:bg-zinc-950/30 dark:text-zinc-400">
                  <th className="w-10 px-3 py-2">Done</th>
                  <th className="px-3 py-2">Topic / Subtopic</th>
                  <th className="hidden w-20 px-3 py-2 text-center sm:table-cell">Est.</th>
                  <th className="hidden w-16 px-2 py-2 text-center md:table-cell">Notes</th>
                  <th className="hidden w-16 px-2 py-2 text-center md:table-cell">Revise</th>
                  <th className="w-40 px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {section.children.map((child, idx) => (
                  <TopicTableRows
                    key={child.id}
                    node={child}
                    depth={0}
                    siblingsCount={section.children.length}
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
                    onScheduleRevision={onScheduleRevision}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )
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

        {/* Full-width Section Tables + Selected Topic Detail Below */}
        <div className="space-y-6">
          <div className="space-y-3">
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
              <div className="space-y-3">
                {tree.map((section, idx) => (
                  <SectionAccordionCard
                    key={section.id}
                    section={section}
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
                    onScheduleRevision={(n) => {
                      setSelectedNodeId(n.id);
                      setRevisionStatusMsg(null);
                      void createRevision
                        .mutateAsync({ roadmapNodeId: n.id })
                        .then(() => {
                          setRevisionStatusMsg(`Revision schedule started for "${n.title}".`);
                        })
                        .catch((err) => {
                          setRevisionStatusMsg(
                            getErrorMessage(err, 'Could not schedule revision'),
                          );
                        });
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Topic Detail Panel */}
          <div>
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
