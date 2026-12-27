import { API_ROUTES } from '@pls/config';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './test/db-helper.js';

describe('Core Productivity Domain (Milestone 3)', () => {
  const app = createApp();

  let tokenA = '';
  let tokenB = '';

  async function registerUser(name: string, email: string): Promise<string> {
    const res = await request(app).post(API_ROUTES.auth.register).send({
      name,
      email,
      password: 'Password123',
    });
    expect(res.status).toBe(201);
    return res.body.data.accessToken as string;
  }

  beforeAll(async () => {
    await startTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await clearTestDatabase();
    tokenA = await registerUser('User A', 'usera@example.com');
    tokenB = await registerUser('User B', 'userb@example.com');
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  describe('Folders', () => {
    it('supports CRUD, nested tree retrieval, circular prevention, and safe deletion', async () => {
      const rootRes = await request(app)
        .post(API_ROUTES.folders)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Computer Science', color: '#3b82f6', position: 0 });
      expect(rootRes.status).toBe(201);
      const rootId = rootRes.body.data.id as string;

      const childRes = await request(app)
        .post(API_ROUTES.folders)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Algorithms', parentId: rootId, position: 1 });
      expect(childRes.status).toBe(201);
      const childId = childRes.body.data.id as string;

      const grandChildRes = await request(app)
        .post(API_ROUTES.folders)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Graphs', parentId: childId, position: 0 });
      expect(grandChildRes.status).toBe(201);
      const grandChildId = grandChildRes.body.data.id as string;

      // Tree retrieval
      const treeRes = await request(app)
        .get(`${API_ROUTES.folders}?tree=true`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(treeRes.status).toBe(200);
      expect(treeRes.body.data).toHaveLength(1);
      expect(treeRes.body.data[0].children[0].children[0].name).toBe('Graphs');

      // Prevent self-parenting
      const selfParent = await request(app)
        .patch(`${API_ROUTES.folders}/${rootId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ parentId: rootId });
      expect(selfParent.status).toBe(400);
      expect(selfParent.body.error.code).toBe('CIRCULAR_REFERENCE');

      // Prevent circular hierarchy
      const circular = await request(app)
        .patch(`${API_ROUTES.folders}/${rootId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ parentId: grandChildId });
      expect(circular.status).toBe(400);
      expect(circular.body.error.code).toBe('CIRCULAR_REFERENCE');

      // Create task in child folder
      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Solve Dijkstra', folderIds: [childId] });
      expect(taskRes.status).toBe(201);
      const taskId = taskRes.body.data.id as string;

      // Delete child folder -> reparents grandChild to root, unlinks task without deleting task
      const delRes = await request(app)
        .delete(`${API_ROUTES.folders}/${childId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(delRes.status).toBe(200);

      const grandChildAfter = await request(app)
        .get(`${API_ROUTES.folders}/${grandChildId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(grandChildAfter.body.data.parentId).toBe(rootId);

      const taskAfter = await request(app)
        .get(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(taskAfter.status).toBe(200);
      expect(taskAfter.body.data.folderIds).toEqual([]);
    });
  });

  describe('Tags', () => {
    it('supports CRUD, normalizes names, prevents per-user duplicates, and isolates users', async () => {
      const tagRes = await request(app)
        .post(API_ROUTES.tags)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: '  DSA  ', color: '#10b981' });
      expect(tagRes.status).toBe(201);
      const tagId = tagRes.body.data.id as string;

      // Duplicate for same user (different case/spacing) -> 409
      const dupRes = await request(app)
        .post(API_ROUTES.tags)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'dsa' });
      expect(dupRes.status).toBe(409);
      expect(dupRes.body.error.code).toBe('TAG_ALREADY_EXISTS');

      // Different user can use same tag name
      const userBTag = await request(app)
        .post(API_ROUTES.tags)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ name: 'dsa' });
      expect(userBTag.status).toBe(201);

      // Update and delete
      const patchRes = await request(app)
        .patch(`${API_ROUTES.tags}/${tagId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Algorithms' });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.name).toBe('Algorithms');

      const delRes = await request(app)
        .delete(`${API_ROUTES.tags}/${tagId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(delRes.status).toBe(200);
    });
  });

  describe('Tasks', () => {
    it('handles completion/reopening, relationships, filtering, search, and pagination', async () => {
      const folder = await request(app)
        .post(API_ROUTES.folders)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Backend' });
      const tag = await request(app)
        .post(API_ROUTES.tags)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'express' });

      const folderId = folder.body.data.id as string;
      const tagId = tag.body.data.id as string;

      const createRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'Build REST endpoints',
          description: 'Implement Express controllers and services',
          priority: 'high',
          startDate: '2026-12-26T08:00:00.000Z',
          dueDate: '2026-12-27T18:00:00.000Z',
          folderIds: [folderId, folderId],
          tagIds: [tagId],
          recurrence: { frequency: 'weekly', interval: 1, daysOfWeek: [1, 3] },
          estimatedDurationMinutes: 90,
        });
      expect(createRes.status).toBe(201);
      expect(createRes.body.data.folderIds).toEqual([folderId]);
      expect(createRes.body.data.completedAt).toBeNull();
      const taskId = createRes.body.data.id as string;

      // Mark completed -> sets completedAt
      const completeRes = await request(app)
        .patch(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(completeRes.status).toBe(200);
      expect(completeRes.body.data.completedAt).not.toBeNull();

      // Reopen -> clears completedAt
      const reopenRes = await request(app)
        .patch(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'in_progress' });
      expect(reopenRes.status).toBe(200);
      expect(reopenRes.body.data.completedAt).toBeNull();

      // Filter by folder, tag, priority, and search
      const listRes = await request(app)
        .get(
          `${API_ROUTES.tasks}?priority=high&folderId=${folderId}&tagId=${tagId}&search=Express&page=1&limit=10`,
        )
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listRes.status).toBe(200);
      expect(listRes.body.data.items).toHaveLength(1);
      expect(listRes.body.data.meta.total).toBe(1);

      // Reject unauthorized fields
      const badField = await request(app)
        .patch(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ userId: '000000000000000000000000' });
      expect(badField.status).toBe(400);
    });

    it('sorts tasks by semantic priority rank in both directions and validates due-date range', async () => {
      for (const priority of ['low', 'urgent', 'medium', 'high'] as const) {
        const res = await request(app)
          .post(API_ROUTES.tasks)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ title: `Task ${priority}`, priority });
        expect(res.status).toBe(201);
      }

      const descRes = await request(app)
        .get(`${API_ROUTES.tasks}?sortBy=priority&sortOrder=desc`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(descRes.status).toBe(200);
      expect(descRes.body.data.items.map((t: { priority: string }) => t.priority)).toEqual([
        'urgent',
        'high',
        'medium',
        'low',
      ]);

      const ascRes = await request(app)
        .get(`${API_ROUTES.tasks}?sortBy=priority&sortOrder=asc`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(ascRes.status).toBe(200);
      expect(ascRes.body.data.items.map((t: { priority: string }) => t.priority)).toEqual([
        'low',
        'medium',
        'high',
        'urgent',
      ]);

      const invertedDates = await request(app)
        .get(
          `${API_ROUTES.tasks}?dueAfter=2026-12-31T00:00:00.000Z&dueBefore=2026-01-01T00:00:00.000Z`,
        )
        .set('Authorization', `Bearer ${tokenA}`);
      expect(invertedDates.status).toBe(400);
      expect(invertedDates.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Roadmaps, Hierarchical Nodes & Task Linking', () => {
    it('builds node trees, moves nodes, prevents cycles, links tasks, and cleans up on delete', async () => {
      const roadmapRes = await request(app)
        .post(API_ROUTES.roadmaps)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'System Design', category: 'Architecture' });
      expect(roadmapRes.status).toBe(201);
      const roadmapId = roadmapRes.body.data.id as string;

      const secRes = await request(app)
        .post(`${API_ROUTES.roadmaps}/${roadmapId}/nodes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Networking', type: 'section', position: 0 });
      const sectionId = secRes.body.data.id as string;

      const topicRes = await request(app)
        .post(`${API_ROUTES.roadmaps}/${roadmapId}/nodes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'HTTP/2 & QUIC', type: 'topic', parentId: sectionId, position: 0 });
      const topicId = topicRes.body.data.id as string;

      const subRes = await request(app)
        .post(`${API_ROUTES.roadmaps}/${roadmapId}/nodes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Multiplexing', type: 'subtopic', parentId: topicId, position: 0 });
      const subId = subRes.body.data.id as string;

      // Tree retrieval
      const treeRes = await request(app)
        .get(`${API_ROUTES.roadmaps}/${roadmapId}/nodes`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(treeRes.status).toBe(200);
      expect(treeRes.body.data[0].children[0].children[0].title).toBe('Multiplexing');

      // Prevent circular move
      const cycleRes = await request(app)
        .patch(`${API_ROUTES.roadmapNodes}/${sectionId}/move`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ parentId: subId, position: 0 });
      expect(cycleRes.status).toBe(400);
      expect(cycleRes.body.error.code).toBe('CIRCULAR_REFERENCE');

      // Valid move: promote subtopic under section
      const moveRes = await request(app)
        .patch(`${API_ROUTES.roadmapNodes}/${subId}/move`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ parentId: sectionId, position: 1 });
      expect(moveRes.status).toBe(200);
      expect(moveRes.body.data.parentId).toBe(sectionId);

      // Link existing task to roadmap topic (does not create a new task)
      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Read HTTP/2 RFC' });
      const taskId = taskRes.body.data.id as string;

      const linkRes = await request(app)
        .post(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes/${topicId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(linkRes.status).toBe(200);
      expect(linkRes.body.data.roadmapNodeIds).toEqual([topicId]);

      // List tasks for node & nodes for task
      const nodeTasks = await request(app)
        .get(`${API_ROUTES.roadmapNodes}/${topicId}/tasks`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(nodeTasks.status).toBe(200);
      expect(nodeTasks.body.data).toHaveLength(1);

      const taskNodes = await request(app)
        .get(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(taskNodes.status).toBe(200);
      expect(taskNodes.body.data).toHaveLength(1);

      // Unlink
      const unlinkRes = await request(app)
        .delete(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes/${topicId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(unlinkRes.status).toBe(200);
      expect(unlinkRes.body.data.roadmapNodeIds).toEqual([]);

      // Re-link and delete section -> deletes descendants, unlinks task, preserves task
      await request(app)
        .post(`${API_ROUTES.tasks}/${taskId}/roadmap-nodes/${topicId}`)
        .set('Authorization', `Bearer ${tokenA}`);

      const delSec = await request(app)
        .delete(`${API_ROUTES.roadmapNodes}/${sectionId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(delSec.status).toBe(200);

      const taskAfter = await request(app)
        .get(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(taskAfter.status).toBe(200);
      expect(taskAfter.body.data.roadmapNodeIds).toEqual([]);
    });
  });

  describe('Notes & Cleanup', () => {
    it('requires a link, supports partial autosave updates, search, and safe task-delete cleanup', async () => {
      // Reject unlinked note
      const unlinked = await request(app)
        .post(API_ROUTES.notes)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Orphan', content: 'No link' });
      expect(unlinked.status).toBe(400);

      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Study Trees' });
      const taskId = taskRes.body.data.id as string;

      const roadmapRes = await request(app)
        .post(API_ROUTES.roadmaps)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'DSA' });
      const nodeRes = await request(app)
        .post(`${API_ROUTES.roadmaps}/${roadmapRes.body.data.id}/nodes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'AVL Trees' });
      const nodeId = nodeRes.body.data.id as string;

      const taskOnlyNote = await request(app)
        .post(API_ROUTES.notes)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Task Scratchpad', content: 'Initial', taskId });
      expect(taskOnlyNote.status).toBe(201);
      const taskOnlyNoteId = taskOnlyNote.body.data.id as string;

      const dualNote = await request(app)
        .post(API_ROUTES.notes)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'AVL Rotations', content: 'LL, RR, LR, RL', taskId, roadmapNodeId: nodeId });
      expect(dualNote.status).toBe(201);
      const dualNoteId = dualNote.body.data.id as string;

      // Partial autosave update preserves title & links
      const autosave = await request(app)
        .patch(`${API_ROUTES.notes}/${dualNoteId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ content: 'LL, RR, LR, RL updated' });
      expect(autosave.status).toBe(200);
      expect(autosave.body.data.title).toBe('AVL Rotations');
      expect(autosave.body.data.content).toBe('LL, RR, LR, RL updated');

      // Search notes
      const searchRes = await request(app)
        .get(`${API_ROUTES.notes}?search=Rotations`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.items).toHaveLength(1);

      // Delete task -> deletes taskOnlyNote, preserves dualNote with taskId: null
      await request(app)
        .delete(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`);

      const deletedTaskNote = await request(app)
        .get(`${API_ROUTES.notes}/${taskOnlyNoteId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(deletedTaskNote.status).toBe(404);

      const preservedDualNote = await request(app)
        .get(`${API_ROUTES.notes}/${dualNoteId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(preservedDualNote.status).toBe(200);
      expect(preservedDualNote.body.data.taskId).toBeNull();
      expect(preservedDualNote.body.data.roadmapNodeId).toBe(nodeId);
    });

    it('enforces atomic note link invariant on sequential and concurrent unlinks', async () => {
      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Concurrency Task' });
      const taskId = taskRes.body.data.id as string;

      const roadmapRes = await request(app)
        .post(API_ROUTES.roadmaps)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Concurrency Roadmap' });
      const nodeRes = await request(app)
        .post(`${API_ROUTES.roadmaps}/${roadmapRes.body.data.id}/nodes`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Concurrency Topic' });
      const nodeId = nodeRes.body.data.id as string;

      const dualNoteRes = await request(app)
        .post(API_ROUTES.notes)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Dual Note', content: 'Body', taskId, roadmapNodeId: nodeId });
      expect(dualNoteRes.status).toBe(201);
      const noteId = dualNoteRes.body.data.id as string;

      // Concurrent requests attempting to clear different associations
      const [clearTaskRes, clearNodeRes] = await Promise.all([
        request(app)
          .patch(`${API_ROUTES.notes}/${noteId}`)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ taskId: null }),
        request(app)
          .patch(`${API_ROUTES.notes}/${noteId}`)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ roadmapNodeId: null }),
      ]);

      const statuses = [clearTaskRes.status, clearNodeRes.status].sort();
      expect(statuses).toEqual([200, 400]);

      const noteAfter = await request(app)
        .get(`${API_ROUTES.notes}/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(noteAfter.status).toBe(200);
      expect(Boolean(noteAfter.body.data.taskId || noteAfter.body.data.roadmapNodeId)).toBe(true);

      // Removing the remaining association sequentially is also rejected
      const remainingPatch = noteAfter.body.data.taskId
        ? { taskId: null }
        : { roadmapNodeId: null };
      const rejectFinal = await request(app)
        .patch(`${API_ROUTES.notes}/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send(remainingPatch);
      expect(rejectFinal.status).toBe(400);
      expect(rejectFinal.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('associates folders and tags with notes and cleans up on folder/tag delete', async () => {
      const folderRes = await request(app)
        .post(API_ROUTES.folders)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Notes Folder' });
      const folderId = folderRes.body.data.id as string;

      const tagRes = await request(app)
        .post(API_ROUTES.tags)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'notes-tag' });
      const tagId = tagRes.body.data.id as string;

      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Note Host Task' });
      const taskId = taskRes.body.data.id as string;

      const noteRes = await request(app)
        .post(API_ROUTES.notes)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          title: 'Organized Note',
          content: '# Hello',
          taskId,
          folderIds: [folderId],
          tagIds: [tagId],
        });
      expect(noteRes.status).toBe(201);
      expect(noteRes.body.data.folderIds).toEqual([folderId]);
      expect(noteRes.body.data.tagIds).toEqual([tagId]);
      const noteId = noteRes.body.data.id as string;

      const filtered = await request(app)
        .get(`${API_ROUTES.notes}?folderId=${folderId}&tagId=${tagId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(filtered.status).toBe(200);
      expect(filtered.body.data.items).toHaveLength(1);

      await request(app)
        .delete(`${API_ROUTES.folders}/${folderId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      await request(app)
        .delete(`${API_ROUTES.tags}/${tagId}`)
        .set('Authorization', `Bearer ${tokenA}`);

      const afterCleanup = await request(app)
        .get(`${API_ROUTES.notes}/${noteId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(afterCleanup.status).toBe(200);
      expect(afterCleanup.body.data.folderIds).toEqual([]);
      expect(afterCleanup.body.data.tagIds).toEqual([]);
    });
  });

  describe('Ownership Isolation & Invalid Identifiers', () => {
    it('prevents cross-user access and returns 400 on invalid ObjectIds', async () => {
      const folderA = await request(app)
        .post(API_ROUTES.folders)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ name: 'Private Folder' });
      const folderAId = folderA.body.data.id as string;

      // User B cannot read or update User A's folder
      const readB = await request(app)
        .get(`${API_ROUTES.folders}/${folderAId}`)
        .set('Authorization', `Bearer ${tokenB}`);
      expect(readB.status).toBe(404);

      // User B cannot link a task to User A's folder
      const taskB = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenB}`)
        .send({ title: 'User B Task', folderIds: [folderAId] });
      expect(taskB.status).toBe(400);
      expect(taskB.body.error.code).toBe('INVALID_REFERENCE');

      // Invalid ObjectId returns 400 INVALID_IDENTIFIER
      const invalidIdRes = await request(app)
        .get(`${API_ROUTES.tasks}/not-a-valid-object-id`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(invalidIdRes.status).toBe(400);
      expect(invalidIdRes.body.error.code).toBe('INVALID_IDENTIFIER');
    });
  });
});
