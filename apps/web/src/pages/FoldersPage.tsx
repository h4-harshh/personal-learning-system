import type { Folder, FolderTreeNode } from '@pls/shared-types';
import {
  ChevronDown,
  ChevronRight,
  FolderKanban,
  FolderPlus,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from '../components/ui';
import { FolderFormDialog } from '../features/folders/components/FolderFormDialog';
import { useDeleteFolder, useFoldersList } from '../features/folders/hooks/useFolders';
import {
  buildTreeFromFolders,
  getFolderIconComponent,
} from '../features/folders/utils/folder-helpers';
import { getErrorMessage } from '../lib/error';

function FolderTreeRow({
  node,
  depth,
  expandedIds,
  onToggleExpand,
  onAddSubfolder,
  onEdit,
  onDelete,
}: {
  node: FolderTreeNode;
  depth: number;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  onAddSubfolder: (parentId: string) => void;
  onEdit: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
}) {
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const IconComp = getFolderIconComponent(node.icon);

  return (
    <div className="space-y-1.5">
      <div
        className="flex flex-col gap-2 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 transition-colors hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/70 dark:hover:border-zinc-700 sm:flex-row sm:items-center sm:justify-between"
        style={{ marginLeft: `${Math.min(depth, 6) * 20}px` }}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(node.id)}
              aria-label={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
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

          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
            style={{
              backgroundColor: node.color ? `${node.color}1a` : undefined,
              color: node.color ?? '#4f46e5',
            }}
          >
            <IconComp className="h-4 w-4" aria-hidden="true" />
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Link
                to={`/folders/${node.id}`}
                className="truncate text-sm font-medium text-zinc-900 hover:text-indigo-600 dark:text-zinc-100 dark:hover:text-indigo-400"
              >
                {node.name}
              </Link>
              {hasChildren ? (
                <Badge variant="secondary" className="text-[11px]">
                  {node.children.length} sub
                </Badge>
              ) : null}
            </div>
            {node.description ? (
              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                {node.description}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 pl-8 sm:pl-0">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onAddSubfolder(node.id)}
            aria-label={`Add subfolder to ${node.name}`}
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Subfolder</span>
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onEdit(node)}
            aria-label={`Edit ${node.name}`}
            className="h-8 w-8"
          >
            <Pencil className="h-3.5 w-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onDelete(node)}
            aria-label={`Delete ${node.name}`}
            className="h-8 w-8 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {hasChildren && isExpanded ? (
        <div className="space-y-1.5">
          {node.children.map((child) => (
            <FolderTreeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onAddSubfolder={onAddSubfolder}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function FoldersPage() {
  const foldersQuery = useFoldersList();
  const deleteFolder = useDeleteFolder();

  const [search, setSearch] = useState('');
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const allFolders = useMemo(() => foldersQuery.data ?? [], [foldersQuery.data]);

  const filteredFolders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allFolders;
    return allFolders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.description?.toLowerCase().includes(q) ?? false),
    );
  }, [allFolders, search]);

  const folderTree = useMemo(
    () => buildTreeFromFolders(filteredFolders),
    [filteredFolders],
  );

  const expandedIds = useMemo(() => {
    const expanded = new Set<string>();
    for (const f of allFolders) {
      if (!collapsedIds.has(f.id)) {
        expanded.add(f.id);
      }
    }
    return expanded;
  }, [allFolders, collapsedIds]);

  function handleToggleExpand(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  async function handleConfirmDelete() {
    if (!deletingFolder) return;
    setActionError(null);
    try {
      await deleteFolder.mutateAsync(deletingFolder.id);
      setDeletingFolder(null);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete folder'));
    }
  }

  return (
    <PageContainer
      title="Folders"
      description="Organize your tasks into nested folders."
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{allFolders.length} folders</Badge>
          <Button
            onClick={() => {
              setEditingFolder(null);
              setDefaultParentId(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Folder</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="max-w-sm">
          <Input
            aria-label="Search folders"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search folders..."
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

        {foldersQuery.isLoading ? (
          <LoadingState label="Loading folders..." />
        ) : foldersQuery.isError ? (
          <ErrorState
            message={getErrorMessage(foldersQuery.error, 'Failed to load folders')}
            onRetry={() => void foldersQuery.refetch()}
          />
        ) : folderTree.length === 0 ? (
          <EmptyState
            icon={<FolderKanban className="h-5 w-5" aria-hidden="true" />}
            title={search.trim() ? 'No matching folders' : 'No folders yet'}
            description={
              search.trim()
                ? 'Try a different search term.'
                : 'Create your first folder to group related tasks.'
            }
            action={
              !search.trim() ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingFolder(null);
                    setDefaultParentId(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Folder</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="space-y-1.5">
            {folderTree.map((node) => (
              <FolderTreeRow
                key={node.id}
                node={node}
                depth={0}
                expandedIds={expandedIds}
                onToggleExpand={handleToggleExpand}
                onAddSubfolder={(parentId) => {
                  setEditingFolder(null);
                  setDefaultParentId(parentId);
                  setFormOpen(true);
                }}
                onEdit={(folder) => {
                  setEditingFolder(folder);
                  setDefaultParentId(null);
                  setFormOpen(true);
                }}
                onDelete={(folder) => setDeletingFolder(folder)}
              />
            ))}
          </div>
        )}
      </div>

      <FolderFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingFolder(null);
          setDefaultParentId(null);
        }}
        folder={editingFolder}
        defaultParentId={defaultParentId}
        allFolders={allFolders}
      />

      <ConfirmDialog
        open={Boolean(deletingFolder)}
        onClose={() => setDeletingFolder(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete folder"
        description={`Delete "${deletingFolder?.name ?? ''}"? Child folders will be promoted and tasks will remain intact.`}
        confirmLabel="Delete"
        loading={deleteFolder.isPending}
      />
    </PageContainer>
  );
}
