import { ApiClientError } from '@pls/api-client';
import type { Roadmap, RoadmapNodeTree, Task, User } from '@pls/shared-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RoadmapNodeFormDialog } from './features/roadmaps/components/RoadmapNodeFormDialog';
import {
  calculateRoadmapProgress,
  getDescendantNodeIds,
} from './features/roadmaps/utils/roadmap-helpers';
import { apiClient } from './lib/api';
import { RoadmapDetailPage } from './pages/RoadmapDetailPage';
import { RoadmapsPage } from './pages/RoadmapsPage';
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

const roadmap1: Roadmap = {
  id: 'rm-1',
  userId: 'user-1',
  title: 'System Design',
  description: 'Distributed systems fundamentals',
  category: 'Architecture',
  color: '#4f46e5',
  status: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const subNode: RoadmapNodeTree = {
  id: 'node-sub',
  userId: 'user-1',
  roadmapId: 'rm-1',
  title: 'Consistent Hashing',
  parentId: 'node-root-1',
  type: 'subtopic',
  status: 'completed',
  position: 0,
  estimatedDurationMinutes: 30,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  children: [],
};

const rootNode1: RoadmapNodeTree = {
  id: 'node-root-1',
  userId: 'user-1',
  roadmapId: 'rm-1',
  title: 'Caching & Partitioning',
  description: 'Sharding and ring hashing',
  parentId: null,
  type: 'section',
  status: 'in_progress',
  position: 0,
  estimatedDurationMinutes: 60,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  children: [subNode],
};

const rootNode2: RoadmapNodeTree = {
  id: 'node-root-2',
  userId: 'user-1',
  roadmapId: 'rm-1',
  title: 'Load Balancing',
  parentId: null,
  type: 'topic',
  status: 'not_started',
  position: 1,
  estimatedDurationMinutes: 45,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  children: [],
};

const linkedTask: Task = {
  id: 'task-linked',
  userId: 'user-1',
  title: 'Read Dynamo Paper',
  status: 'todo',
  priority: 'high',
  startDate: null,
  dueDate: null,
  completedAt: null,
  folderIds: ['folder-1'],
  tagIds: ['tag-1'],
  roadmapNodeIds: ['node-root-1'],
  recurrence: null,
  estimatedDurationMinutes: 45,
  actualDurationMinutes: null,
  position: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const unlinkedTask: Task = {
  ...linkedTask,
  id: 'task-unlinked',
  title: 'Implement Token Bucket',
  roadmapNodeIds: [],
};

function renderWithQuery(ui: React.ReactNode, initialRoute = '/') {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Roadmap Management UI (Milestone 4.5)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.getState().setSession(mockUser, 'access-token');
  });

  describe('Progress Helpers & Circular Prevention', () => {
    it('calculates roadmap progress without double-counting nested topics', () => {
      // rootNode1 (in_progress), subNode (completed), rootNode2 (not_started) => 1 / 3 = 33%
      const stats = calculateRoadmapProgress([rootNode1, rootNode2]);
      expect(stats).toEqual({ completed: 1, total: 3, percentage: 33 });

      const excluded = getDescendantNodeIds([rootNode1, rootNode2], 'node-root-1');
      expect(Array.from(excluded)).toEqual(['node-root-1', 'node-sub']);
    });
  });

  describe('RoadmapsPage', () => {
    it('handles empty, error, listing, create, edit, and delete', async () => {
      vi.spyOn(apiClient, 'listRoadmaps')
        .mockRejectedValueOnce(
          new ApiClientError(500, { code: 'INTERNAL_SERVER_ERROR', message: 'Roadmap load error' }),
        )
        .mockResolvedValueOnce({ success: true, data: [] })
        .mockResolvedValue({ success: true, data: [roadmap1] });
      vi.spyOn(apiClient, 'getRoadmapNodesTree').mockResolvedValue({
        success: true,
        data: [rootNode1, rootNode2],
      });

      const createSpy = vi
        .spyOn(apiClient, 'createRoadmap')
        .mockResolvedValue({ success: true, data: roadmap1 });
      const updateSpy = vi
        .spyOn(apiClient, 'updateRoadmap')
        .mockResolvedValue({ success: true, data: { ...roadmap1, title: 'Updated Design' } });
      const deleteSpy = vi
        .spyOn(apiClient, 'deleteRoadmap')
        .mockResolvedValue({ success: true, data: { deleted: true, id: 'rm-1' } });

      renderWithQuery(<RoadmapsPage />);
      expect(await screen.findByText('Roadmap load error')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      expect(await screen.findByText('No roadmaps yet')).toBeInTheDocument();

      cleanup();
      renderWithQuery(<RoadmapsPage />);
      expect(await screen.findByText('System Design')).toBeInTheDocument();
      expect(await screen.findByText('1 / 3 topics completed')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Create Roadmap' }));
      fireEvent.change(screen.getByLabelText('Roadmap title'), { target: { value: 'DSA Prep' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create roadmap' }));
      await waitFor(() => expect(createSpy).toHaveBeenCalledTimes(1));

      fireEvent.click(screen.getByRole('button', { name: 'Edit System Design' }));
      fireEvent.change(screen.getByLabelText('Roadmap title'), {
        target: { value: 'Updated Design' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
      await waitFor(() =>
        expect(updateSpy).toHaveBeenCalledWith(
          'rm-1',
          expect.objectContaining({ title: 'Updated Design' }),
        ),
      );

      fireEvent.click(screen.getByRole('button', { name: 'Delete System Design' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith('rm-1'));
    });
  });

  describe('RoadmapDetailPage — Topics, Reorder & Task Linking', () => {
    beforeEach(() => {
      vi.spyOn(apiClient, 'getRoadmap').mockResolvedValue({ success: true, data: roadmap1 });
      vi.spyOn(apiClient, 'getRoadmapNodesTree').mockResolvedValue({
        success: true,
        data: [rootNode1, rootNode2],
      });
      vi.spyOn(apiClient, 'listRoadmapNodeTasks').mockResolvedValue({
        success: true,
        data: [linkedTask],
      });
      vi.spyOn(apiClient, 'listTasks').mockResolvedValue({
        success: true,
        data: {
          items: [linkedTask, unlinkedTask],
          meta: { page: 1, limit: 50, total: 2, totalPages: 1 },
        },
      });
      vi.spyOn(apiClient, 'listFolders').mockResolvedValue({ success: true, data: [] });
      vi.spyOn(apiClient, 'listTags').mockResolvedValue({ success: true, data: [] });
    });

    it('renders tree, expand/collapse, reorder, create/edit/delete topics, and excludes descendants', async () => {
      const createNodeSpy = vi
        .spyOn(apiClient, 'createRoadmapNode')
        .mockResolvedValue({ success: true, data: rootNode2 });
      const updateNodeSpy = vi
        .spyOn(apiClient, 'updateRoadmapNode')
        .mockResolvedValue({ success: true, data: { ...rootNode1, status: 'completed' } });
      const moveNodeSpy = vi
        .spyOn(apiClient, 'moveRoadmapNode')
        .mockResolvedValue({ success: true, data: rootNode2 });
      const deleteNodeSpy = vi
        .spyOn(apiClient, 'deleteRoadmapNode')
        .mockResolvedValue({ success: true, data: { deleted: true, id: 'node-root-2' } });

      renderWithQuery(
        <Routes>
          <Route path="/roadmaps/:roadmapId" element={<RoadmapDetailPage />} />
        </Routes>,
        '/roadmaps/rm-1',
      );

      expect(await screen.findByText('33%')).toBeInTheDocument();
      expect(screen.getAllByText('Consistent Hashing')).toHaveLength(2);

      // Collapse & expand (tree item hides while detail panel subtopic chip remains)
      fireEvent.click(screen.getByRole('button', { name: 'Collapse Caching & Partitioning' }));
      expect(screen.getAllByText('Consistent Hashing')).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: 'Expand Caching & Partitioning' }));
      expect(screen.getAllByText('Consistent Hashing')).toHaveLength(2);

      // Mark topic complete
      fireEvent.click(screen.getByRole('button', { name: 'Mark Caching & Partitioning complete' }));
      await waitFor(() =>
        expect(updateNodeSpy).toHaveBeenCalledWith('node-root-1', { status: 'completed' }),
      );

      // Reorder Load Balancing up
      fireEvent.click(screen.getByRole('button', { name: 'Move Load Balancing up' }));
      await waitFor(() => expect(moveNodeSpy).toHaveBeenCalled());

      // Create root topic
      fireEvent.click(screen.getByRole('button', { name: 'Add Topic' }));
      fireEvent.change(screen.getByLabelText('Topic title'), { target: { value: 'Replication' } });
      fireEvent.click(screen.getByRole('button', { name: 'Add topic' }));
      await waitFor(() => expect(createNodeSpy).toHaveBeenCalledTimes(1));

      // Create subtopic under Load Balancing
      fireEvent.click(screen.getByRole('button', { name: 'Add subtopic to Load Balancing' }));
      fireEvent.change(screen.getByLabelText('Topic title'), { target: { value: 'L7 Proxies' } });
      fireEvent.click(screen.getByRole('button', { name: 'Add topic' }));
      await waitFor(() =>
        expect(createNodeSpy).toHaveBeenLastCalledWith(
          'rm-1',
          expect.objectContaining({ title: 'L7 Proxies', parentId: 'node-root-2' }),
        ),
      );

      // Delete Load Balancing
      fireEvent.click(screen.getByRole('button', { name: 'Delete Load Balancing' }));
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(deleteNodeSpy).toHaveBeenCalledWith('node-root-2'));

      // Circular prevention: editing rootNode1 excludes self and subNode
      renderWithQuery(
        <RoadmapNodeFormDialog
          open
          onClose={() => undefined}
          roadmapId="rm-1"
          tree={[rootNode1, rootNode2]}
          node={rootNode1}
        />,
      );
      const parentSelect = screen.getByLabelText('Parent topic') as HTMLSelectElement;
      const optionValues = Array.from(parentSelect.options).map((o) => o.value);
      expect(optionValues).not.toContain('node-root-1');
      expect(optionValues).not.toContain('node-sub');
      expect(optionValues).toContain('node-root-2');
    });

    it('links, unlinks, and creates tasks from topic detail panel', async () => {
      const linkSpy = vi
        .spyOn(apiClient, 'linkTaskToRoadmapNode')
        .mockResolvedValue({ success: true, data: unlinkedTask });
      const unlinkSpy = vi
        .spyOn(apiClient, 'unlinkTaskFromRoadmapNode')
        .mockResolvedValue({ success: true, data: linkedTask });
      const createTaskSpy = vi
        .spyOn(apiClient, 'createTask')
        .mockResolvedValue({ success: true, data: linkedTask });

      renderWithQuery(
        <Routes>
          <Route path="/roadmaps/:roadmapId" element={<RoadmapDetailPage />} />
        </Routes>,
        '/roadmaps/rm-1',
      );

      expect(await screen.findByText('Read Dynamo Paper')).toBeInTheDocument();

      // Link existing task
      fireEvent.change(screen.getByLabelText('Select task to link'), {
        target: { value: 'task-unlinked' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Link' }));
      await waitFor(() => expect(linkSpy).toHaveBeenCalledWith('task-unlinked', 'node-root-1'));

      // Unlink task
      fireEvent.click(screen.getByRole('button', { name: 'Unlink Read Dynamo Paper' }));
      await waitFor(() => expect(unlinkSpy).toHaveBeenCalledWith('task-linked', 'node-root-1'));

      // Create new task from topic
      fireEvent.click(screen.getByRole('button', { name: 'New Task' }));
      fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'Topic Task' } });
      fireEvent.click(screen.getByRole('button', { name: 'Create task' }));
      await waitFor(() =>
        expect(createTaskSpy).toHaveBeenCalledWith(
          expect.objectContaining({
            title: 'Topic Task',
            roadmapNodeIds: ['node-root-1'],
          }),
        ),
      );
    });
  });
});
