import type { Note } from '@pls/shared-types';
import { updateNoteSchema } from '@pls/shared-validation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from '../../../lib/error';
import { useUpdateNote } from './useNotes';

export type AutosaveStatus = 'idle' | 'dirty' | 'saving' | 'saved' | 'error';

const AUTOSAVE_DELAY_MS = 800;

export function useNoteAutosave(note: Note | null) {
  const updateNote = useUpdateNote();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const lastSavedRef = useRef<{ id: string; title: string; content: string } | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (!note) {
      lastSavedRef.current = null;
      setTitle('');
      setContent('');
      setStatus('idle');
      setErrorMessage(null);
      return;
    }

    if (lastSavedRef.current?.id !== note.id) {
      lastSavedRef.current = {
        id: note.id,
        title: note.title,
        content: note.content,
      };
      setTitle(note.title);
      setContent(note.content);
      setStatus('idle');
      setErrorMessage(null);
    }
  }, [note]);

  const performSave = useCallback(
    async (noteId: string, nextTitle: string, nextContent: string) => {
      const last = lastSavedRef.current;
      if (last && last.id === noteId && last.title === nextTitle && last.content === nextContent) {
        return;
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
        return;
      }

      setStatus('saving');
      setErrorMessage(null);

      try {
        const updated = await updateNote.mutateAsync({
          id: noteId,
          input: parsed.data,
        });
        lastSavedRef.current = {
          id: updated.id,
          title: updated.title,
          content: updated.content,
        };
        setStatus('saved');
      } catch (err) {
        setStatus('error');
        setErrorMessage(getErrorMessage(err, 'Failed to save note'));
      }
    },
    [updateNote],
  );

  useEffect(() => {
    if (!note) return;
    const last = lastSavedRef.current;
    if (last && last.id === note.id && last.title === title && last.content === content) {
      return;
    }

    setStatus('dirty');
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }

    timerRef.current = setTimeout(() => {
      void performSave(note.id, title, content);
    }, AUTOSAVE_DELAY_MS);

    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [note, title, content, performSave]);

  const hasUnsavedChanges =
    status === 'dirty' || status === 'saving' || status === 'error';

  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  const flushSave = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (!note) return;
    await performSave(note.id, title, content);
  }, [note, title, content, performSave]);

  const discardChanges = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const last = lastSavedRef.current;
    if (last) {
      setTitle(last.title);
      setContent(last.content);
    }
    setStatus('idle');
    setErrorMessage(null);
  }, []);

  return {
    title,
    setTitle,
    content,
    setContent,
    status,
    errorMessage,
    hasUnsavedChanges,
    flushSave,
    discardChanges,
  };
}
