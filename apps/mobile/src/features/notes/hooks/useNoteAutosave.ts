import { ApiClientError } from '@pls/api-client';
import type { Note } from '@pls/shared-types';
import { updateNoteSchema } from '@pls/shared-validation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useUpdateNote } from './useNotes';

export type AutosaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

export const MOBILE_AUTOSAVE_DELAY_MS = 800;

export function useNoteAutosave(note: Note | null) {
  const updateNote = useUpdateNote();
  const mutateAsyncRef = useRef(updateNote.mutateAsync);
  mutateAsyncRef.current = updateNote.mutateAsync;

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lastSavedRef = useRef<{ id: string; title: string; content: string } | null>(null);
  const latestDraftRef = useRef<{ id: string; title: string; content: string } | null>(null);
  const saveSeqRef = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latestDraftRef.current = note ? { id: note.id, title, content } : null;
  }, [note, title, content]);

  useEffect(() => {
    if (!note) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      lastSavedRef.current = null;
      setTitle('');
      setContent('');
      setStatus('idle');
      setErrorMessage(null);
      return;
    }

    if (lastSavedRef.current?.id !== note.id) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      lastSavedRef.current = { id: note.id, title: note.title, content: note.content };
      setTitle(note.title);
      setContent(note.content);
      setStatus('idle');
      setErrorMessage(null);
    }
  }, [note]);

  const performSave = useCallback(
    async (noteId: string, nextTitle: string, nextContent: string): Promise<boolean> => {
      const last = lastSavedRef.current;
      if (last && last.id === noteId && last.title === nextTitle && last.content === nextContent) {
        return true;
      }

      const trimmedTitle = nextTitle.trim();
      const parsed = updateNoteSchema.safeParse({
        title: trimmedTitle,
        content: nextContent,
      });

      if (!parsed.success) {
        setStatus('error');
        setErrorMessage(
          parsed.error.flatten().fieldErrors.title?.[0] ?? 'Invalid note content',
        );
        return false;
      }

      const seq = ++saveSeqRef.current;
      setStatus('saving');
      setErrorMessage(null);

      try {
        const updated = await mutateAsyncRef.current({
          id: noteId,
          input: parsed.data,
        });
        lastSavedRef.current = {
          id: updated.id,
          title: updated.title,
          content: updated.content,
        };
        const latest = latestDraftRef.current;
        if (
          seq === saveSeqRef.current &&
          (!latest ||
            (latest.id === updated.id &&
              latest.title === updated.title &&
              latest.content === updated.content))
        ) {
          setStatus('saved');
        }
        return true;
      } catch (err) {
        if (seq === saveSeqRef.current) {
          setStatus('error');
          setErrorMessage(err instanceof ApiClientError ? err.message : 'Failed to save note');
        }
        return false;
      }
    },
    [],
  );

  const scheduleSave = useCallback(
    (noteId: string, nextTitle: string, nextContent: string) => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setStatus('dirty');
      setErrorMessage(null);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void performSave(noteId, nextTitle, nextContent);
      }, MOBILE_AUTOSAVE_DELAY_MS);
    },
    [performSave],
  );

  const handleTitleChange = useCallback(
    (nextTitle: string) => {
      setTitle(nextTitle);
      if (note) {
        scheduleSave(note.id, nextTitle, content);
      }
    },
    [note, content, scheduleSave],
  );

  const handleContentChange = useCallback(
    (nextContent: string) => {
      setContent(nextContent);
      if (note) {
        scheduleSave(note.id, title, nextContent);
      }
    },
    [note, title, scheduleSave],
  );

  const flushPendingSave = useCallback(async (): Promise<boolean> => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!note) return true;
    return performSave(note.id, title, content);
  }, [note, title, content, performSave]);

  const retrySave = useCallback(() => {
    void flushPendingSave();
  }, [flushPendingSave]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const hasUnsavedChanges = Boolean(
    note &&
      lastSavedRef.current &&
      (lastSavedRef.current.title !== title || lastSavedRef.current.content !== content),
  );

  return {
    title,
    content,
    status,
    errorMessage,
    hasUnsavedChanges,
    handleTitleChange,
    handleContentChange,
    flushPendingSave,
    retrySave,
  };
}
