import type { Folder, Note, Tag, Task } from '@pls/shared-types';
import { ExternalLink, FileText, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Badge,
  Button,
  Dialog,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
} from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { useRoadmapsList } from '../../roadmaps/hooks/useRoadmaps';
import { useNoteAutosave } from '../hooks/useNoteAutosave';
import { useNotesList } from '../hooks/useNotes';
import { MarkdownEditor } from './MarkdownEditor';
import { NoteFormDialog } from './NoteFormDialog';

export interface TaskNotesDialogProps {
  task: Task | null;
  onClose: () => void;
  folders: Folder[];
  tags: Tag[];
}

export function TaskNotesDialog({ task, onClose, folders, tags }: TaskNotesDialogProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);

  const notesQuery = useNotesList({
    page: 1,
    limit: 50,
    ...(task ? { taskId: task.id } : {}),
  });
  const roadmapsQuery = useRoadmapsList();

  const autosave = useNoteAutosave(editingNote);

  if (!task) {
    return null;
  }

  const notes = notesQuery.data?.items ?? [];
  const totalNotes = notesQuery.data?.meta.total ?? notes.length;

  function handleCloseDialog() {
    setEditingNote(null);
    onClose();
  }

  return (
    <>
      <Dialog
        open={Boolean(task)}
        onClose={handleCloseDialog}
        title={`Notes for "${task.title}"`}
        description="View, edit, or create Markdown notes linked to this task."
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <Badge variant="secondary">{totalNotes} notes</Badge>
            <div className="flex items-center gap-2">
              {editingNote ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    autosave.discardChanges();
                    setEditingNote(null);
                  }}
                >
                  Back to list
                </Button>
              ) : null}
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add Note</span>
              </Button>
            </div>
          </div>

          {editingNote ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <Input
                  aria-label="Edit task note title"
                  value={autosave.title}
                  onChange={(e) => autosave.setTitle(e.target.value)}
                />
                <div className="flex shrink-0 items-center gap-1.5">
                  {autosave.status === 'saving' ? (
                    <Badge variant="secondary">Saving...</Badge>
                  ) : autosave.status === 'saved' ? (
                    <Badge variant="success">Saved</Badge>
                  ) : autosave.status === 'dirty' ? (
                    <Badge variant="warning">Unsaved</Badge>
                  ) : autosave.status === 'error' ? (
                    <Badge variant="danger">{autosave.errorMessage ?? 'Error'}</Badge>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => void autosave.flushSave()}
                  >
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      autosave.discardChanges();
                      setEditingNote(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>
              <MarkdownEditor value={autosave.content} onChange={autosave.setContent} />
            </div>
          ) : notesQuery.isLoading ? (
            <LoadingState label="Loading task notes..." className="py-6" />
          ) : notesQuery.isError ? (
            <ErrorState
              message={getErrorMessage(notesQuery.error, 'Failed to load task notes')}
              onRetry={() => void notesQuery.refetch()}
            />
          ) : notes.length === 0 ? (
            <EmptyState
              icon={<FileText className="h-5 w-5" aria-hidden="true" />}
              title="No notes for this task yet"
              description="Create a Markdown note linked directly to this task."
              action={
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Note</span>
                </Button>
              }
            />
          ) : (
            <ul className="space-y-2">
              {notes.map((note) => (
                <li
                  key={note.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 px-3.5 py-2.5 dark:border-zinc-800/80"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {note.title}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-zinc-500 dark:text-zinc-400">
                      {note.content || 'Empty note'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingNote(note)}
                      aria-label={`Edit note ${note.title}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Link
                      to={`/notes/${note.id}`}
                      onClick={handleCloseDialog}
                      aria-label={`Open ${note.title} in Notes`}
                      className="inline-flex h-8 items-center gap-1 rounded-md px-2 text-xs font-medium text-indigo-600 hover:bg-zinc-100 dark:text-indigo-400 dark:hover:bg-zinc-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open</span>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>

      <NoteFormDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        defaultTaskId={task.id}
        tasks={[task]}
        roadmaps={roadmapsQuery.data ?? []}
        folders={folders}
        tags={tags}
      />
    </>
  );
}
