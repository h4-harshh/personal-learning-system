import { ApiClientError } from '@pls/api-client';
import type { ImportPreviewResult, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from './lib/api';
import { ImportExportPage } from './pages/ImportExportPage';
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

function renderImportExport() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/import-export']}>
        <Routes>
          <Route path="/import-export" element={<ImportExportPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CSV/Excel Import & Export (Milestone 4.9)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      status: 'authenticated',
      user: mockUser,
      accessToken: 'token',
    });

    if (!URL.createObjectURL) {
      URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    }
    if (!URL.revokeObjectURL) {
      URL.revokeObjectURL = vi.fn();
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    }
  });

  it('downloads CSV and Excel templates and exports workspace data', async () => {
    const templateSpy = vi.spyOn(apiClient, 'downloadTemplate').mockResolvedValue({
      blob: new Blob(['roadmap,taskTitle'], { type: 'text/csv' }),
      filename: 'learning-plan-template.csv',
    });
    const exportSpy = vi.spyOn(apiClient, 'exportData').mockResolvedValue({
      blob: new Blob(['data'], { type: 'application/octet-stream' }),
      filename: 'roadmaps-export.xlsx',
    });

    renderImportExport();

    fireEvent.click(screen.getByRole('button', { name: 'Download CSV Template' }));
    await waitFor(() => expect(templateSpy).toHaveBeenCalledWith('csv'));

    fireEvent.click(screen.getByRole('button', { name: 'Download Excel Template' }));
    await waitFor(() => expect(templateSpy).toHaveBeenCalledWith('xlsx'));

    fireEvent.change(screen.getByLabelText('Data to Export'), {
      target: { value: 'roadmaps' },
    });
    fireEvent.change(screen.getByLabelText('File Format'), {
      target: { value: 'xlsx' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Export XLSX' }));
    await waitFor(() => expect(exportSpy).toHaveBeenCalledWith('roadmaps', 'xlsx'));
  });

  it('displays validation errors on invalid files and requires skipDuplicates before confirming duplicates', async () => {
    const invalidPreview: ImportPreviewResult = {
      valid: false,
      totalRows: 1,
      summary: { roadmapsToCreate: 0, topicsToCreate: 0, tasksToCreate: 0, duplicateCount: 0 },
      rows: [],
      errors: [{ row: 2, column: 'taskTitle', message: 'Spreadsheet formulas are not allowed' }],
      duplicates: [],
    };

    const dupPreview: ImportPreviewResult = {
      valid: true,
      totalRows: 2,
      summary: { roadmapsToCreate: 1, topicsToCreate: 1, tasksToCreate: 1, duplicateCount: 1 },
      rows: [
        {
          row: 2,
          roadmap: 'Systems',
          topic: 'Raft',
          taskTitle: 'Implement Raft',
          priority: 'high',
          status: 'todo',
        },
        {
          row: 3,
          roadmap: 'Systems',
          topic: 'Raft',
          taskTitle: 'Existing Task',
          priority: 'medium',
          status: 'todo',
        },
      ],
      errors: [],
      duplicates: [
        {
          row: 3,
          kind: 'existing_task',
          title: 'Existing Task',
          message: 'Task "Existing Task" already exists in your workspace',
        },
      ],
    };

    const previewSpy = vi
      .spyOn(apiClient, 'previewImport')
      .mockResolvedValueOnce({ success: true, data: invalidPreview })
      .mockResolvedValueOnce({ success: true, data: dupPreview });

    const confirmSpy = vi.spyOn(apiClient, 'confirmImport').mockResolvedValue({
      success: true,
      data: {
        createdRoadmaps: 1,
        createdTopics: 1,
        createdTasks: 1,
        skippedDuplicates: 1,
      },
    });

    renderImportExport();

    const fileInput = screen.getByLabelText('Upload learning plan file');
    const badFile = new File(['bad'], 'bad.csv', { type: 'text/csv' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    fireEvent.click(screen.getByRole('button', { name: 'Validate & Preview' }));

    expect(
      await screen.findByText(/Row 2 \(taskTitle\): Spreadsheet formulas are not allowed/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeDisabled();

    // Upload valid file with 1 duplicate
    const goodFile = new File(['good'], 'good.csv', { type: 'text/csv' });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    fireEvent.click(screen.getByRole('button', { name: 'Validate & Preview' }));

    expect(await screen.findByText('Implement Raft')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('button', { name: 'Confirm Import' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Import' }));
    await waitFor(() => expect(confirmSpy).toHaveBeenCalledWith(expect.any(FormData), true));
    expect(
      await screen.findByText(
        /Import complete: created 1 roadmaps, 1 topics, and 1 tasks \(1 duplicates skipped\)/,
      ),
    ).toBeInTheDocument();
    expect(previewSpy).toHaveBeenCalledTimes(2);
  });

  it('provides Import and Export actions directly on TasksPage', async () => {
    vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 15, total: 0, totalPages: 1 } },
    });
    const exportSpy = vi.spyOn(apiClient, 'exportData').mockResolvedValue({
      blob: new Blob(['id,title'], { type: 'text/csv' }),
      filename: 'tasks-export.csv',
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/tasks']}>
          <Routes>
            <Route path="/tasks" element={<TasksPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Import' }));
    expect(await screen.findByText('Import Learning Plan')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close dialog' }));

    fireEvent.click(screen.getByRole('button', { name: 'Export tasks' }));
    fireEvent.click(await screen.findByText('Export CSV (.csv)'));
    await waitFor(() => expect(exportSpy).toHaveBeenCalledWith('tasks', 'csv'));
  });

  it('displays row preview table inside ImportPlanDialog and handles ExportMenuButton errors', async () => {
    vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [] });
    vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
      success: true,
      data: { items: [], meta: { page: 1, limit: 15, total: 0, totalPages: 1 } },
    });

    vi.spyOn(apiClient, 'previewImport').mockResolvedValue({
      success: true,
      data: {
        valid: true,
        totalRows: 1,
        summary: { roadmapsToCreate: 1, topicsToCreate: 1, tasksToCreate: 1, duplicateCount: 0 },
        rows: [
          {
            row: 2,
            roadmap: 'Systems',
            topic: 'Raft',
            taskTitle: 'Modal Preview Task',
            priority: 'high',
            status: 'todo',
            dueDate: '2026-12-30T09:00:00.000Z',
          },
        ],
        errors: [],
        duplicates: [],
      },
    });
    vi.spyOn(apiClient, 'exportData').mockRejectedValueOnce(
      new ApiClientError(500, { code: 'EXPORT_FAILED', message: 'Export server failure' }),
    );

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={['/tasks']}>
          <Routes>
            <Route path="/tasks" element={<TasksPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // Export error handling
    fireEvent.click(await screen.findByRole('button', { name: 'Export tasks' }));
    fireEvent.click(await screen.findByText('Export CSV (.csv)'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Export server failure');
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss export error' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();

    // Import modal row preview table
    fireEvent.click(screen.getByRole('button', { name: 'Import' }));
    const fileInput = screen.getByLabelText('Upload learning plan file');
    fireEvent.change(fileInput, {
      target: { files: [new File(['taskTitle'], 'plan.csv', { type: 'text/csv' })] },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validate & Preview' }));

    expect(await screen.findByText('Modal Preview Task')).toBeInTheDocument();
    expect(screen.getByText('2026-12-30')).toBeInTheDocument();
  });
});
