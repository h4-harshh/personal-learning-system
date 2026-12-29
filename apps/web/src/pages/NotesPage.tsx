import type { ListNotesQuery, Note } from '@pls/shared-types';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Link, useNavigate, useParams } from 'react-router-dom';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { PageContainer } from '../components/layout/PageContainer';
import { ExportMenuButton } from '../features/import-export/components/ExportMenuButton';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  cn,
} from '../components/ui';
import { MarkdownEditor } from '../features/notes/components/MarkdownEditor';
import { NoteFormDialog } from '../features/notes/components/NoteFormDialog';
import { useNoteAutosave } from '../features/notes/hooks/useNoteAutosave';
import {
  useDeleteNote,
  useNoteDetail,
  useNotesList,
  useUpdateNote,
} from '../features/notes/hooks/useNotes';
import { useRoadmapsList, useRoadmapsNodeTrees } from '../features/roadmaps/hooks/useRoadmaps';
import { flattenRoadmapTree } from '../features/roadmaps/utils/roadmap-helpers';
import { useTaskTaxonomy, useTasksList } from '../features/tasks/hooks/useTasks';
import { getErrorMessage } from '../lib/error';

const PAGE_LIMIT = 15;

export function NotesPage() {
  const { noteId } = useParams<{ noteId: string }>();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [taskFilter, setTaskFilter] = useState('');
  const [topicFilter, setTopicFilter] = useState('');
  const [sortBy, setSortBy] = useState<'updatedAt' | 'alphabetical'>('updatedAt');
  const [page, setPage] = useState(1);

  const [createOpen, setCreateOpen] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);

  const query = useMemo<ListNotesQuery>(
    () => ({
      page,
      limit: PAGE_LIMIT,
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(folderFilter ? { folderId: folderFilter } : {}),
      ...(tagFilter ? { tagId: tagFilter } : {}),
      ...(taskFilter ? { taskId: taskFilter } : {}),
      ...(topicFilter ? { roadmapNodeId: topicFilter } : {}),
    }),
    [page, search, folderFilter, tagFilter, taskFilter, topicFilter],
  );

  const notesQuery = useNotesList(query);
  const { folders, tags } = useTaskTaxonomy();
  const tasksQuery = useTasksList({ page: 1, limit: 50, sortBy: 'createdAt', sortOrder: 'desc' });
  const roadmapsQuery = useRoadmapsList();
  const roadmaps = useMemo(() => roadmapsQuery.data ?? [], [roadmapsQuery.data]);
  const roadmapTrees = useRoadmapsNodeTrees(roadmaps.map((r) => r.id));

  const { topicOptions, nodeRoadmapMap } = useMemo(() => {
    const options: Array<{ value: string; label: string }> = [];
    const rmMap = new Map<string, string>();
    roadmaps.forEach((rm, idx) => {
      const tree = roadmapTrees[idx]?.data;
      if (!tree) return;
      for (const { node, depth } of flattenRoadmapTree(tree)) {
        rmMap.set(node.id, rm.id);
        options.push({
          value: node.id,
          label: `${rm.title} / ${'— '.repeat(depth)}${node.title}`,
        });
      }
    });
    return { topicOptions: options, nodeRoadmapMap: rmMap };
  }, [roadmaps, roadmapTrees]);

  const rawItems = useMemo(() => notesQuery.data?.items ?? [], [notesQuery.data]);
  const items = useMemo(() => {
    if (sortBy === 'alphabetical') {
      return [...rawItems].sort((a, b) => a.title.localeCompare(b.title));
    }
    return rawItems;
  }, [rawItems, sortBy]);
  const activeNoteId = noteId ?? items[0]?.id ?? null;
  const noteDetailQuery = useNoteDetail(activeNoteId);

  const activeNote = useMemo(() => {
    if (noteDetailQuery.data) return noteDetailQuery.data;
    return items.find((n) => n.id === activeNoteId) ?? null;
  }, [noteDetailQuery.data, items, activeNoteId]);

  const autosave = useNoteAutosave(activeNote);
  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders]);
  const tagMap = useMemo(() => new Map(tags.map((t) => [t.id, t])), [tags]);

  async function handleSelectNote(id: string) {
    setLinkError(null);
    if (autosave.hasUnsavedChanges) {
      await autosave.flushSave();
    }
    setIsEditing(false);
    navigate(`/notes/${id}`);
  }

  async function handleUpdateLinks(nextTaskId: string | null, nextNodeId: string | null) {
    if (!activeNote) return;
    setLinkError(null);
    if (!nextTaskId && !nextNodeId) {
      setLinkError('A note must stay linked to at least one task or roadmap topic.');
      return;
    }
    try {
      await updateNote.mutateAsync({
        id: activeNote.id,
        input: { taskId: nextTaskId, roadmapNodeId: nextNodeId },
      });
    } catch (err) {
      setLinkError(getErrorMessage(err, 'Failed to update note links'));
    }
  }

  async function handleToggleFolder(folderId: string) {
    if (!activeNote) return;
    const next = activeNote.folderIds.includes(folderId)
      ? activeNote.folderIds.filter((id) => id !== folderId)
      : [...activeNote.folderIds, folderId];
    await updateNote.mutateAsync({ id: activeNote.id, input: { folderIds: next } });
  }

  async function handleToggleTag(tagId: string) {
    if (!activeNote) return;
    const next = activeNote.tagIds.includes(tagId)
      ? activeNote.tagIds.filter((id) => id !== tagId)
      : [...activeNote.tagIds, tagId];
    await updateNote.mutateAsync({ id: activeNote.id, input: { tagIds: next } });
  }

  async function handleConfirmDelete() {
    if (!deletingNote) return;
    await deleteNote.mutateAsync(deletingNote.id);
    setDeletingNote(null);
    if (activeNote?.id === deletingNote.id) {
      navigate('/notes', { replace: true });
    }
  }

  const totalNotes = notesQuery.data?.meta.total ?? 0;
  const totalPages = notesQuery.data?.meta.totalPages ?? 1;

  return (
    <PageContainer
      title="Notes"
      description="Write and organize Markdown notes linked to tasks and roadmap topics."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{totalNotes} notes</Badge>
          <ExportMenuButton dataType="notes" />
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Note</span>
          </Button>
        </div>
      }
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Notes List & Filters */}
        <div className="space-y-3 lg:col-span-4">
          <Input
            aria-label="Search notes"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search notes..."
            leftIcon={<Search className="h-4 w-4" />}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
            <Select
              aria-label="Filter notes by folder"
              value={folderFilter}
              onChange={(e) => {
                setFolderFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All folders' },
                ...folders.map((f) => ({ value: f.id, label: f.name })),
              ]}
            />

            <Select
              aria-label="Filter notes by tag"
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All tags' },
                ...tags.map((t) => ({ value: t.id, label: `#${t.name}` })),
              ]}
            />

            <Select
              aria-label="Filter notes by task"
              value={taskFilter}
              onChange={(e) => {
                setTaskFilter(e.target.value);
                setPage(1);
              }}
              options={[
                { value: '', label: 'All tasks' },
                ...(tasksQuery.data?.items ?? []).map((t) => ({
                  value: t.id,
                  label: t.title,
                })),
              ]}
            />

            <Select
              aria-label="Filter notes by topic"
              value={topicFilter}
              onChange={(e) => {
                setTopicFilter(e.target.value);
                setPage(1);
              }}
              options={[{ value: '', label: 'All roadmap topics' }, ...topicOptions]}
            />

            <Select
              aria-label="Sort notes"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updatedAt' | 'alphabetical')}
              options={[
                { value: 'updatedAt', label: 'Recently updated' },
                { value: 'alphabetical', label: 'Alphabetical (A–Z)' },
              ]}
            />
          </div>

          {notesQuery.isLoading ? (
            <LoadingState label="Loading notes..." />
          ) : notesQuery.isError ? (
            <ErrorState
              message={getErrorMessage(notesQuery.error, 'Failed to load notes')}
              onRetry={() => void notesQuery.refetch()}
            />
          ) : items.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="No notes found"
              description="Create a note linked to a task or roadmap topic to start writing."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Note</span>
                </Button>
              }
            />
          ) : (
            <div className="space-y-2">
              {items.map((note) => {
                const selected = note.id === activeNote?.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => void handleSelectNote(note.id)}
                    className={cn(
                      'w-full rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer',
                      selected
                        ? 'border-indigo-500 bg-indigo-50/50 dark:border-indigo-400 dark:bg-indigo-500/10'
                        : 'border-zinc-200/80 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-900/70 dark:hover:border-zinc-700',
                    )}
                  >
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {note.title}
                    </p>
                    <p className="mt-1 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {note.content || 'Empty note'}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-400">
                      <span>{new Date(note.updatedAt).toLocaleDateString()}</span>
                      {note.folderIds.map((fid) => (
                        <Badge key={fid} variant="secondary" className="text-[10px]">
                          {folderMap.get(fid)?.name ?? 'Folder'}
                        </Badge>
                      ))}
                      {note.tagIds.map((tid) => (
                        <Badge key={tid} variant="outline" className="text-[10px]">
                          #{tagMap.get(tid)?.name ?? 'tag'}
                        </Badge>
                      ))}
                    </div>
                  </button>
                );
              })}

              {totalPages > 1 ? (
                <div className="flex items-center justify-between pt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Prev</span>
                  </Button>
                  <span className="text-xs text-zinc-500">
                    {page} / {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Right: Active Note Editor */}
        <div className="space-y-4 lg:col-span-8">
          {noteId && noteDetailQuery.isError && !activeNote ? (
            <ErrorState
              message={getErrorMessage(noteDetailQuery.error, 'Note not found')}
              onRetry={() => void noteDetailQuery.refetch()}
            />
          ) : activeNote ? (
            <>
              {isEditing ? (
                <>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex-1">
                      <Input
                        aria-label="Active note title"
                        value={autosave.title}
                        onChange={(e) => autosave.setTitle(e.target.value)}
                        className="text-base font-semibold"
                      />
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {autosave.status === 'saving' ? (
                        <Badge variant="secondary">
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Saving...</span>
                        </Badge>
                      ) : autosave.status === 'saved' ? (
                        <Badge variant="success">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>Saved</span>
                        </Badge>
                      ) : autosave.status === 'dirty' ? (
                        <Badge variant="warning">Unsaved changes</Badge>
                      ) : autosave.status === 'error' ? (
                        <div className="flex items-center gap-1.5">
                          <Badge variant="danger">{autosave.errorMessage ?? 'Save error'}</Badge>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void autosave.flushSave()}
                            aria-label="Retry save"
                          >
                            Retry
                          </Button>
                        </div>
                      ) : null}

                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void autosave.flushSave()}
                        aria-label="Save note now"
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>Save</span>
                      </Button>

                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          autosave.discardChanges();
                          setIsEditing(false);
                        }}
                        aria-label="Cancel editing"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Cancel</span>
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletingNote(activeNote)}
                        aria-label="Delete active note"
                        className="text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Created: {new Date(activeNote.createdAt).toLocaleString()}
                    </span>
                    <span>Updated: {new Date(activeNote.updatedAt).toLocaleString()}</span>
                  </div>

                  {linkError ? (
                    <div
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300"
                    >
                      {linkError}
                    </div>
                  ) : null}

                  {/* Associations */}
                  <div className="grid grid-cols-1 gap-3 rounded-xl border border-zinc-200/80 bg-white p-3 sm:grid-cols-2 dark:border-zinc-800/80 dark:bg-zinc-900/70">
                    <Select
                      label="Linked task"
                      value={activeNote.taskId ?? ''}
                      onChange={(e) =>
                        void handleUpdateLinks(
                          e.target.value || null,
                          activeNote.roadmapNodeId,
                        )
                      }
                      options={[
                        { value: '', label: 'None' },
                        ...(tasksQuery.data?.items ?? []).map((t) => ({
                          value: t.id,
                          label: t.title,
                        })),
                      ]}
                    />

                    <Select
                      label="Linked roadmap topic"
                      value={activeNote.roadmapNodeId ?? ''}
                      onChange={(e) =>
                        void handleUpdateLinks(
                          activeNote.taskId,
                          e.target.value || null,
                        )
                      }
                      options={[{ value: '', label: 'None' }, ...topicOptions]}
                    />

                    {folders.length > 0 ? (
                      <div className="space-y-1">
                        <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Folders
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {folders.map((f) => {
                            const selected = activeNote.folderIds.includes(f.id);
                            return (
                              <button
                                key={f.id}
                                type="button"
                                onClick={() => void handleToggleFolder(f.id)}
                                className={cn(
                                  'rounded-md border px-2 py-0.5 text-xs cursor-pointer',
                                  selected
                                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-300'
                                    : 'border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400',
                                )}
                              >
                                {f.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}

                    {tags.length > 0 ? (
                      <div className="space-y-1">
                        <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                          Tags
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {tags.map((t) => {
                            const selected = activeNote.tagIds.includes(t.id);
                            return (
                              <button
                                key={t.id}
                                type="button"
                                onClick={() => void handleToggleTag(t.id)}
                                className={cn(
                                  'rounded-md border px-2 py-0.5 text-xs cursor-pointer',
                                  selected
                                    ? 'border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-400 dark:bg-indigo-500/15 dark:text-indigo-300'
                                    : 'border-zinc-200 text-zinc-600 dark:border-zinc-800 dark:text-zinc-400',
                                )}
                              >
                                #{t.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <MarkdownEditor
                    value={autosave.content}
                    onChange={autosave.setContent}
                    title={autosave.title}
                    onTitleChange={autosave.setTitle}
                    statusSlot={
                      <>
                        {autosave.status === 'saving' ? (
                          <Badge variant="secondary">Saving...</Badge>
                        ) : autosave.status === 'saved' ? (
                          <Badge variant="success">Saved</Badge>
                        ) : autosave.status === 'dirty' ? (
                          <Badge variant="warning">Unsaved changes</Badge>
                        ) : autosave.status === 'error' ? (
                          <Badge variant="danger">{autosave.errorMessage ?? 'Save error'}</Badge>
                        ) : null}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => void autosave.flushSave()}
                        >
                          Save
                        </Button>
                      </>
                    }
                  />
                </>
              ) : (
                <div className="space-y-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <h2 className="text-xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                        {activeNote.title}
                      </h2>
                      <div className="flex flex-wrap items-center gap-4 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          Created: {new Date(activeNote.createdAt).toLocaleString()}
                        </span>
                        <span>Updated: {new Date(activeNote.updatedAt).toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Button
                        size="sm"
                        onClick={() => setIsEditing(true)}
                        aria-label="Edit note"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeletingNote(activeNote)}
                        aria-label="Delete active note"
                        className="text-zinc-500 hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeNote.taskId ? (
                      <Link
                        to="/tasks"
                        className="inline-flex items-center rounded-md border border-zinc-200 px-2 py-0.5 text-xs font-medium text-indigo-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-indigo-400 dark:hover:bg-zinc-800"
                      >
                        Task:{' '}
                        {(tasksQuery.data?.items ?? []).find((t) => t.id === activeNote.taskId)
                          ?.title ?? activeNote.taskId}
                      </Link>
                    ) : null}
                    {activeNote.roadmapNodeId ? (
                      <Link
                        to={
                          nodeRoadmapMap.get(activeNote.roadmapNodeId)
                            ? `/roadmaps/${nodeRoadmapMap.get(activeNote.roadmapNodeId)}`
                            : '/roadmaps'
                        }
                        className="inline-flex items-center rounded-md border border-zinc-200 px-2 py-0.5 text-xs font-medium text-indigo-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-indigo-400 dark:hover:bg-zinc-800"
                      >
                        Topic:{' '}
                        {topicOptions.find((o) => o.value === activeNote.roadmapNodeId)?.label ??
                          activeNote.roadmapNodeId}
                      </Link>
                    ) : null}
                    {activeNote.folderIds.map((fid) => (
                      <Badge key={fid} variant="secondary">
                        {folderMap.get(fid)?.name ?? 'Folder'}
                      </Badge>
                    ))}
                    {activeNote.tagIds.map((tid) => (
                      <Badge key={tid} variant="outline">
                        #{tagMap.get(tid)?.name ?? 'tag'}
                      </Badge>
                    ))}
                  </div>

                  <div
                    data-testid="note-read-view"
                    className="markdown-preview min-h-[340px] rounded-xl border border-zinc-200/80 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-950"
                  >
                    {activeNote.content.trim().length > 0 ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
                        {activeNote.content}
                      </ReactMarkdown>
                    ) : (
                      <p className="text-xs italic text-zinc-400">
                        This note is empty. Click Edit to start writing.
                      </p>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="Select or create a note"
              description="Choose a note from the list or create a new Markdown note."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" />
                  <span>New Note</span>
                </Button>
              }
            />
          )}
        </div>
      </div>

      <NoteFormDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setIsEditing(true);
          navigate(`/notes/${id}`);
        }}
        tasks={tasksQuery.data?.items ?? []}
        roadmaps={roadmaps}
        folders={folders}
        tags={tags}
      />

      <ConfirmDialog
        open={Boolean(deletingNote)}
        onClose={() => setDeletingNote(null)}
        onConfirm={() => void handleConfirmDelete()}
        title="Delete note"
        description={`Are you sure you want to delete "${deletingNote?.title ?? ''}"?`}
        confirmLabel="Delete"
        loading={deleteNote.isPending}
      />
    </PageContainer>
  );
}
