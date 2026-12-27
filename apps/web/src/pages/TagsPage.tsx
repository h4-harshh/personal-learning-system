import type { Tag } from '@pls/shared-types';
import { Hash, Pencil, Plus, Search, Tag as TagIcon, Trash2 } from 'lucide-react';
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
import { TagFormDialog } from '../features/tags/components/TagFormDialog';
import { useDeleteTag, useTagsList } from '../features/tags/hooks/useTags';
import { getErrorMessage } from '../lib/error';

export function TagsPage() {
  const tagsQuery = useTagsList();
  const deleteTag = useDeleteTag();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [deletingTag, setDeletingTag] = useState<Tag | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const allTags = useMemo(() => tagsQuery.data ?? [], [tagsQuery.data]);
  const filteredTags = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allTags;
    return allTags.filter((t) => t.name.toLowerCase().includes(q));
  }, [allTags, search]);

  async function handleConfirmDelete() {
    if (!deletingTag) return;
    setActionError(null);
    try {
      await deleteTag.mutateAsync(deletingTag.id);
      setDeletingTag(null);
    } catch (err) {
      setActionError(getErrorMessage(err, 'Failed to delete tag'));
    }
  }

  return (
    <PageContainer
      title="Tags"
      description="Label and cross-filter tasks across folders and roadmaps."
      actions={
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{allTags.length} tags</Badge>
          <Button
            onClick={() => {
              setEditingTag(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create Tag</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="max-w-sm">
          <Input
            aria-label="Search tags"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tags..."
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

        {tagsQuery.isLoading ? (
          <LoadingState label="Loading tags..." />
        ) : tagsQuery.isError ? (
          <ErrorState
            message={getErrorMessage(tagsQuery.error, 'Failed to load tags')}
            onRetry={() => void tagsQuery.refetch()}
          />
        ) : filteredTags.length === 0 ? (
          <EmptyState
            icon={<TagIcon className="h-5 w-5" aria-hidden="true" />}
            title={search.trim() ? 'No matching tags' : 'No tags yet'}
            description={
              search.trim()
                ? 'Try a different search term.'
                : 'Create your first tag to categorize tasks.'
            }
            action={
              !search.trim() ? (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingTag(null);
                    setFormOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create Tag</span>
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filteredTags.map((tag) => (
              <div
                key={tag.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-4 py-3 transition-colors hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/70 dark:hover:border-zinc-700"
              >
                <Link
                  to={`/tags/${tag.id}`}
                  className="flex min-w-0 items-center gap-2.5 text-sm font-medium text-zinc-900 hover:text-indigo-600 dark:text-zinc-100 dark:hover:text-indigo-400"
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md"
                    style={{
                      backgroundColor: tag.color ? `${tag.color}1a` : undefined,
                      color: tag.color ?? '#4f46e5',
                    }}
                  >
                    <Hash className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <span className="truncate">{tag.name}</span>
                </Link>

                <div className="flex shrink-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => {
                      setEditingTag(tag);
                      setFormOpen(true);
                    }}
                    aria-label={`Edit ${tag.name}`}
                    className="h-8 w-8"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeletingTag(tag)}
                    aria-label={`Delete ${tag.name}`}
                    className="h-8 w-8 text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <TagFormDialog
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingTag(null);
        }}
        tag={editingTag}
      />

      <ConfirmDialog
        open={Boolean(deletingTag)}
        onClose={() => setDeletingTag(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete tag"
        description={`Delete tag "#${deletingTag?.name ?? ''}"? It will be unlinked from all tasks without deleting any tasks.`}
        confirmLabel="Delete"
        loading={deleteTag.isPending}
      />
    </PageContainer>
  );
}
