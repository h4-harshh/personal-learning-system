import { ApiClientError } from '@pls/api-client';
import type { Folder, Note, Roadmap, RoadmapNodeTree, Tag, Task, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MarkdownEditor } from './features/notes/components/MarkdownEditor';
import { apiClient } from './lib/api';
import { DashboardPage } from './pages/DashboardPage';
import { NotesPage } from './pages/NotesPage';
import { TasksPage } from './pages/TasksPage';
import { useAuthStore } from './store/auth';

const mockUser: User = {
  id: 'user-1',
  name: 'Alex Learner',
  email: 'alex@example.com',
  isActive: true,
  preferences: {
    timezone: 'UTC',
    theme: 'system',
    revisionIntervals: [1, 3, 7, 15, 30],
    dailySummaryEnabled: false,
    dailySummaryTime: '09:00',
    notificationsEnabled: true,
  },
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const folder1: Folder = {
  id: 'folder-1',
  userId: 'user-1',
  name: 'Systems',
  parentId: null,
  position: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const tag1: Tag = {
  id: 'tag-1',
  userId: 'user-1',
  name: 'architecture',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const task1: Task = {
  id: 'task-1',
  userId: 'user-1',
  title: 'Study Raft',
  status: 'todo',
  priority: 'high',
  startDate: null,
  dueDate: null,
  completedAt: null,
  folderIds: [],
  tagIds: [],
  roadmapNodeIds: [],
  recurrence: null,
  estimatedDurationMinutes: null,
  actualDurationMinutes: null,
  position: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const roadmap1: Roadmap = {
  id: 'rm-1',
  userId: 'user-1',
  title: 'Distributed Systems',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const node1: RoadmapNodeTree = {
  id: 'node-1',
  userId: 'user-1',
  roadmapId: 'rm-1',
  title: 'Consensus',
  parentId: null,
  type: 'topic',
  status: 'in_progress',
  position: 0,
  estimatedDurationMinutes: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  children: [],
};

const note1: Note = {
  id: 'note-1',
  userId: 'user-1',
  title: 'Raft Notes',
  content: '# Raft\n\n- Leader election\n\n```ts\nconst term = 1;\n```',
  taskId: 'task-1',
  roadmapNodeId: 'node-1',
  folderIds: ['folder-1'],
  tagIds: ['tag-1'],
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
};

function renderWithQuery(ui: React.ReactNode, initialRoute = '/notes') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Notes Management & Markdown Editor (Milestone 4.6)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().setSession(mockUser, 'access-token');
    vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [folder1] });
    vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [tag1] });
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [task1], meta: { page: 1, limit: 50, total: 1, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listRoadmaps').mockResolvedValue({ success: true, data: [roadmap1] });
    vi.spyOn(apiClient, 'getRoadmapNodesTree').mockResolvedValue({
      success: true,
      data: [node1],
    });
  });

  it('renders Markdown preview with GFM table, code block, and fullscreen toggle', () => {
    const onChange = vi.fn();
    const md = '# Heading\n\n| A | B |\n| --- | --- |\n| 1 | 2 |\n\n> Quote\n\n```ts\nconst x = 1;\n```';

    render(<MarkdownEditor value={md} onChange={onChange} />);

    const preview = screen.getByTestId('markdown-preview');
    expect(preview.querySelector('h1')?.textContent).toBe('Heading');
    expect(preview.querySelector('table')).not.toBeNull();
    expect(preview.querySelector('blockquote')).not.toBeNull();
    expect(preview.querySelector('pre code')).not.toBeNull();

    // Fullscreen toggle
    fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }));
    expect(screen.getByRole('button', { name: 'Exit fullscreen' })).toBeInTheDocument();

    // Switch to preview-only mode hides textarea
    fireEvent.click(screen.getByRole('button', { name: 'Preview mode' }));
    expect(screen.queryByLabelText('Markdown content')).not.toBeInTheDocument();
  });

  it('handles empty and error states, creates, updates associations, and deletes notes', async () => {
    vi.spyOn(apiClient, 'listNotes')
      .mockRejectedValueOnce(
        new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Notes load error' }),
      )
      .mockResolvedValueOnce({
        success: true,
        data: { items: [], meta: { page: 1, limit: 15, total: 0, totalPages: 1 } },
      })
      .mockResolvedValue({
        success: true,
        data: { items: [note1], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
      });
    vi.spyOn(apiClient, 'getNote').mockResolvedValue({ success: true, data: note1 });
    const createSpy = vi
      .spyOn(apiClient, 'createNote')
      .mockResolvedValue({ success: true, data: note1 });
    const updateSpy = vi
      .spyOn(apiClient, 'updateNote')
      .mockResolvedValue({ success: true, data: note1 });
    const deleteSpy = vi
      .spyOn(apiClient, 'deleteNote')
      .mockResolvedValue({ success: true, data: { deleted: true, id: 'note-1' } });

    renderWithQuery(
      <Routes>
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/notes/:noteId" element={<NotesPage />} />
      </Routes>,
    );

    expect(await screen.findByText('Notes load error')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No notes found')).toBeInTheDocument();

    // Re-render with note1
    cleanup();
    renderWithQuery(
      <Routes>
        <Route path="/notes" element={<NotesPage />} />
        <Route path="/notes/:noteId" element={<NotesPage />} />
      </Routes>,
    );

    expect(await screen.findByTestId('note-read-view')).toBeInTheDocument();

    // Enter edit mode to toggle folder association
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    expect(await screen.findByDisplayValue('Raft Notes')).toBeInTheDocument();

    // Toggle folder association on active note
    fireEvent.click(screen.getByRole('button', { name: 'Systems' }));
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith('note-1', { folderIds: [] }),
    );

    // Create note (requires task or topic link)
    fireEvent.click(screen.getByRole('button', { name: 'New Note' }));
    fireEvent.change(screen.getByLabelText('Note title'), { target: { value: 'New Note' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
    expect(
      await screen.findByText('Note must be linked to at least a task or a roadmap topic'),
    ).toBeInTheDocument();
    expect(createSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getAllByLabelText('Linked task').at(-1)!, {
      target: { value: 'task-1' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
    await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));

    // Delete note
    fireEvent.click(screen.getByRole('button', { name: 'Delete active note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('note-1'));
  });

  it('autosaves changes after debounce and avoids redundant saves', async () => {
    vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [note1], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'getNote').mockResolvedValue({ success: true, data: note1 });
    const updateSpy = vi
      .spyOn(apiClient, 'updateNote')
      .mockResolvedValue({ success: true, data: { ...note1, content: 'Updated markdown' } });

    renderWithQuery(
      <Routes>
        <Route path="/notes/:noteId" element={<NotesPage />} />
      </Routes>,
      '/notes/note-1',
    );

    expect(await screen.findByTestId('note-read-view')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    expect(await screen.findByDisplayValue('Raft Notes')).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Markdown content'), {
      target: { value: 'Updated markdown' },
    });
    expect(screen.getByText('Unsaved changes')).toBeInTheDocument();

    await waitFor(
      () =>
        expect(updateSpy).toHaveBeenCalledWith('note-1', {
          title: 'Raft Notes',
          content: 'Updated markdown',
        }),
      { timeout: 2500 },
    );

    expect(await screen.findByText('Saved')).toBeInTheDocument();
  });

  it('supports explicit Edit and Cancel without losing saved content', async () => {
    vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [note1], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'getNote').mockResolvedValue({ success: true, data: note1 });
    const updateSpy = vi.spyOn(apiClient, 'updateNote');

    renderWithQuery(
      <Routes>
        <Route path="/notes/:noteId" element={<NotesPage />} />
      </Routes>,
      '/notes/note-1',
    );

    expect(await screen.findByTestId('note-read-view')).toBeInTheDocument();
    expect(screen.queryByLabelText('Markdown content')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    expect(await screen.findByDisplayValue('Raft Notes')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Active note title'), {
      target: { value: 'Unsaved Draft Title' },
    });
    fireEvent.change(screen.getByLabelText('Markdown content'), {
      target: { value: 'Unsaved draft body' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Cancel editing' }));

    expect(await screen.findByTestId('note-read-view')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Raft Notes' })).toBeInTheDocument();
    expect(updateSpy).not.toHaveBeenCalled();

    // Re-entering edit mode restores the saved title and content
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    expect(await screen.findByDisplayValue('Raft Notes')).toBeInTheDocument();
    expect(screen.getByLabelText('Markdown content')).toHaveValue(note1.content);
  });

  it('passes search, folder, tag, and task filters to backend', async () => {
    const listSpy = vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [note1], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'getNote').mockResolvedValue({ success: true, data: note1 });

    renderWithQuery(
      <Routes>
        <Route path="/notes" element={<NotesPage />} />
      </Routes>,
    );

    await screen.findByTestId('note-read-view');

    fireEvent.change(screen.getByLabelText('Search notes'), { target: { value: 'Raft' } });
    fireEvent.change(screen.getByLabelText('Filter notes by folder'), {
      target: { value: 'folder-1' },
    });
    fireEvent.change(screen.getByLabelText('Filter notes by tag'), {
      target: { value: 'tag-1' },
    });
    fireEvent.change(screen.getByLabelText('Filter notes by task'), {
      target: { value: 'task-1' },
    });

    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({
          search: 'Raft',
          folderId: 'folder-1',
          tagId: 'tag-1',
          taskId: 'task-1',
        }),
      ),
    );
  });

  it('creates, views, and edits task-linked notes directly from a task card', async () => {
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [task1], meta: { page: 1, limit: 15, total: 1, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listNotes')
      .mockResolvedValueOnce({
        success: true,
        data: { items: [], meta: { page: 1, limit: 50, total: 0, totalPages: 1 } },
      })
      .mockResolvedValue({
        success: true,
        data: { items: [note1], meta: { page: 1, limit: 50, total: 1, totalPages: 1 } },
      });
    const createSpy = vi
      .spyOn(apiClient, 'createNote')
      .mockResolvedValue({ success: true, data: note1 });
    const updateSpy = vi
      .spyOn(apiClient, 'updateNote')
      .mockResolvedValue({ success: true, data: { ...note1, content: 'Updated task note' } });

    renderWithQuery(
      <Routes>
        <Route path="/tasks" element={<TasksPage />} />
        <Route path="/notes/:noteId" element={<NotesPage />} />
      </Routes>,
      '/tasks',
    );

    const notesBtn = await screen.findByRole('button', { name: 'Notes for Study Raft' });
    fireEvent.click(notesBtn);

    expect(await screen.findByText('No notes for this task yet')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Add Note' })[0]!);
    fireEvent.change(screen.getByLabelText('Note title'), { target: { value: 'Task Note 1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));

    await waitFor(() =>
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Task Note 1',
          taskId: 'task-1',
        }),
      ),
    );

    expect(await screen.findByText('1 notes')).toBeInTheDocument();
    expect(screen.getByText('Raft Notes')).toBeInTheDocument();

    // Edit existing task note inline
    fireEvent.click(screen.getByRole('button', { name: 'Edit note Raft Notes' }));
    fireEvent.change(screen.getByLabelText('Markdown content'), {
      target: { value: 'Updated task note' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith('note-1', {
        title: 'Raft Notes',
        content: 'Updated task note',
      }),
    );
  });

  it('handles failed autosave with Retry, rapid successive edits, sorting, topic filter, linking, and fullscreen title/status', async () => {
    const noteAlpha: Note = {
      ...note1,
      id: 'note-alpha',
      title: 'Alpha Note',
      roadmapNodeId: 'node-1',
    };
    const listSpy = vi.spyOn(apiClient, 'listNotes').mockResolvedValue({
      success: true,
      data: { items: [note1, noteAlpha], meta: { page: 1, limit: 15, total: 2, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'getNote').mockResolvedValue({ success: true, data: noteAlpha });

    let resolveFirst!: (val: { success: true; data: Note }) => void;
    const firstPromise = new Promise<{ success: true; data: Note }>((res) => {
      resolveFirst = res;
    });
    const updateSpy = vi
      .spyOn(apiClient, 'updateNote')
      .mockResolvedValueOnce({
        success: true,
        data: { ...noteAlpha, roadmapNodeId: null },
      })
      .mockRejectedValueOnce(
        new ApiClientError(500, { code: 'SAVE_FAILED', message: 'Network save error' }),
      )
      .mockImplementationOnce(() => firstPromise)
      .mockResolvedValue({
        success: true,
        data: { ...noteAlpha, content: 'Second edit' },
      });

    renderWithQuery(
      <Routes>
        <Route path="/notes/:noteId" element={<NotesPage />} />
      </Routes>,
      '/notes/note-alpha',
    );

    expect(await screen.findByTestId('note-read-view')).toBeInTheDocument();

    // Linked task & roadmap topic navigation links
    expect(screen.getByRole('link', { name: /Task: Study Raft/ })).toHaveAttribute('href', '/tasks');
    expect(screen.getByRole('link', { name: /Topic:.*Consensus/ })).toHaveAttribute(
      'href',
      '/roadmaps/rm-1',
    );

    // Sorting alphabetically and filtering by topic
    fireEvent.change(screen.getByLabelText('Sort notes'), { target: { value: 'alphabetical' } });
    fireEvent.change(screen.getByLabelText('Filter notes by topic'), {
      target: { value: 'node-1' },
    });
    await waitFor(() =>
      expect(listSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ roadmapNodeId: 'node-1' }),
      ),
    );

    // Enter edit mode
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));

    // Unlink roadmap topic while task remains linked
    fireEvent.change(screen.getByLabelText('Linked roadmap topic'), { target: { value: '' } });
    await waitFor(() =>
      expect(updateSpy).toHaveBeenCalledWith('note-alpha', {
        taskId: 'task-1',
        roadmapNodeId: null,
      }),
    );

    // Failed autosave -> Retry
    fireEvent.change(screen.getByLabelText('Markdown content'), {
      target: { value: 'First edit' },
    });
    expect(
      await screen.findByText('Network save error', {}, { timeout: 2500 }),
    ).toBeInTheDocument();

    // Retry triggers save; edit again while in-flight to test race condition protection
    fireEvent.click(screen.getByRole('button', { name: 'Retry save' }));
    fireEvent.change(screen.getByLabelText('Markdown content'), {
      target: { value: 'Second edit' },
    });
    resolveFirst({ success: true, data: { ...noteAlpha, content: 'First edit' } });

    // Latest content must remain 'Second edit' and eventually save
    await waitFor(() =>
      expect(updateSpy).toHaveBeenLastCalledWith('note-alpha', {
        title: 'Alpha Note',
        content: 'Second edit',
      }),
    );
    expect(screen.getByLabelText('Markdown content')).toHaveValue('Second edit');

    // Fullscreen mode keeps title and save status visible
    fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }));
    expect(screen.getByLabelText('Fullscreen note title')).toHaveValue('Alpha Note');
  });

  it('displays Recent Notes on DashboardPage with View all notes link and empty state', async () => {
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 1, total: 0, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listRevisions').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
    });
    vi.spyOn(apiClient, 'listNotes')
      .mockResolvedValueOnce({
        success: true,
        data: { items: [note1], meta: { page: 1, limit: 5, total: 1, totalPages: 1 } },
      })
      .mockResolvedValueOnce({
        success: true,
        data: { items: [], meta: { page: 1, limit: 5, total: 0, totalPages: 1 } },
      });

    renderWithQuery(
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
      </Routes>,
      '/dashboard',
    );

    expect(await screen.findByText('Recent Notes')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all notes' })).toHaveAttribute('href', '/notes');
    expect(await screen.findByRole('link', { name: /Raft Notes/ })).toHaveAttribute(
      'href',
      '/notes/note-1',
    );

    cleanup();
    renderWithQuery(
      <Routes>
        <Route path="/dashboard" element={<DashboardPage />} />
      </Routes>,
      '/dashboard',
    );
    expect(await screen.findByText('No notes yet')).toBeInTheDocument();
  });
});
