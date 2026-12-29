import { API_ROUTES } from '@pls/config';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { RevisionModel } from './models/revision.model.js';
import { UserModel } from './models/user.model.js';
import { revisionRepository } from './repositories/revision.repository.js';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './test/db-helper.js';

describe('Revision Reminder System (Milestone 4.8)', () => {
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
    vi.useRealTimers();
    await clearTestDatabase();
    tokenA = await registerUser('User A', 'rev-a@example.com');
    tokenB = await registerUser('User B', 'rev-b@example.com');
  });

  afterAll(async () => {
    vi.useRealTimers();
    await stopTestDatabase();
  });

  it('creates a revision schedule for a task and calculates all 5 spaced-repetition intervals', async () => {
    const taskRes = await request(app)
      .post(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Master Raft Consensus', priority: 'high' });
    expect(taskRes.status).toBe(201);
    const taskId = taskRes.body.data.id as string;

    // Day 0: 2026-01-01T10:00:00.000Z -> Revision 1 scheduled for +1 day (2026-01-02)
    const createRes = await request(app)
      .post(API_ROUTES.revisions)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ taskId, startDate: '2026-01-01T10:00:00.000Z' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data).toMatchObject({
      sourceType: 'task',
      taskId,
      sourceTitle: 'Master Raft Consensus',
      revisionNumber: 1,
      intervalDays: 1,
      scheduledDate: '2026-01-02T10:00:00.000Z',
      status: 'pending',
      scheduleFinished: false,
    });

    // Duplicate active schedule is rejected
    const dupRes = await request(app)
      .post(API_ROUTES.revisions)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ taskId });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('REVISION_ALREADY_EXISTS');

    // Complete R1 on Jan 1 -> R2 scheduled for Jan 3 (+2 days = 3 - 1)
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T12:00:00.000Z'));

    const r1Complete = await request(app)
      .post(`${API_ROUTES.revisions}/${createRes.body.data.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(r1Complete.status).toBe(200);
    expect(r1Complete.body.data.scheduleFinished).toBe(false);
    expect(r1Complete.body.data.nextRevision).toMatchObject({
      revisionNumber: 2,
      intervalDays: 3,
      scheduledDate: '2026-01-03T12:00:00.000Z',
      status: 'pending',
    });

    // Complete R2 on Jan 3 -> R3 scheduled for Jan 7 (+4 days = 7 - 3)
    vi.setSystemTime(new Date('2026-01-03T12:00:00.000Z'));
    const r2Complete = await request(app)
      .post(`${API_ROUTES.revisions}/${r1Complete.body.data.nextRevision.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(r2Complete.status).toBe(200);
    expect(r2Complete.body.data.nextRevision).toMatchObject({
      revisionNumber: 3,
      intervalDays: 7,
      scheduledDate: '2026-01-07T12:00:00.000Z',
    });

    // Complete R3 on Jan 7 -> R4 scheduled for Jan 28 (+21 days = 28 - 7)
    vi.setSystemTime(new Date('2026-01-07T12:00:00.000Z'));
    const r3Complete = await request(app)
      .post(`${API_ROUTES.revisions}/${r2Complete.body.data.nextRevision.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(r3Complete.status).toBe(200);
    expect(r3Complete.body.data.nextRevision).toMatchObject({
      revisionNumber: 4,
      intervalDays: 28,
      scheduledDate: '2026-01-28T12:00:00.000Z',
    });

    // Complete R4 on Jan 28 -> R5 scheduled for Mar 31 (+62 days = 90 - 28)
    vi.setSystemTime(new Date('2026-01-28T12:00:00.000Z'));
    const r4Complete = await request(app)
      .post(`${API_ROUTES.revisions}/${r3Complete.body.data.nextRevision.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(r4Complete.status).toBe(200);
    expect(r4Complete.body.data.nextRevision).toMatchObject({
      revisionNumber: 5,
      intervalDays: 90,
      scheduledDate: '2026-03-31T12:00:00.000Z',
    });

    // Complete R5 -> scheduleFinished: true, no R6
    vi.setSystemTime(new Date('2026-03-31T12:00:00.000Z'));
    const r5Complete = await request(app)
      .post(`${API_ROUTES.revisions}/${r4Complete.body.data.nextRevision.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(r5Complete.status).toBe(200);
    expect(r5Complete.body.data.scheduleFinished).toBe(true);
    expect(r5Complete.body.data.nextRevision).toBeNull();
    expect(r5Complete.body.data.completedRevision.scheduleFinished).toBe(true);

    // Re-completing R5 is rejected
    const repeatRes = await request(app)
      .post(`${API_ROUTES.revisions}/${r4Complete.body.data.nextRevision.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(repeatRes.status).toBe(409);
  });

  it('supports roadmap nodes, prevents out-of-order completion, enforces ownership, and supports cancel & filters', async () => {
    const rmRes = await request(app)
      .post(API_ROUTES.roadmaps)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Distributed Systems' });
    expect(rmRes.status).toBe(201);

    const nodeRes = await request(app)
      .post(`${API_ROUTES.roadmaps}/${rmRes.body.data.id}/nodes`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Paxos', type: 'topic' });
    expect(nodeRes.status).toBe(201);
    const nodeId = nodeRes.body.data.id as string;

    // User B cannot schedule a revision on User A's roadmap node
    const unauthCreate = await request(app)
      .post(API_ROUTES.revisions)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ roadmapNodeId: nodeId });
    expect(unauthCreate.status).toBe(404);

    // User A creates revision for roadmap node
    const rev1Res = await request(app)
      .post(API_ROUTES.revisions)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ roadmapNodeId: nodeId, startDate: '2026-02-01T08:00:00.000Z' });
    expect(rev1Res.status).toBe(201);
    const rev1 = rev1Res.body.data;

    // User B cannot complete or cancel User A's revision
    const unauthComplete = await request(app)
      .post(`${API_ROUTES.revisions}/${rev1.id}/complete`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(unauthComplete.status).toBe(404);

    // Out-of-order completion guard
    vi.spyOn(revisionRepository, 'findLowerPendingRevision').mockResolvedValueOnce({} as never);
    const outOfOrderRes = await request(app)
      .post(`${API_ROUTES.revisions}/${rev1.id}/complete`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(outOfOrderRes.status).toBe(409);
    expect(outOfOrderRes.body.error.code).toBe('OUT_OF_ORDER_REVISION');

    // Filter by sourceType and date range
    const listRes = await request(app)
      .get(API_ROUTES.revisions)
      .query({
        status: 'pending',
        sourceType: 'roadmap_node',
        dueAfter: '2026-02-01T00:00:00.000Z',
        dueBefore: '2026-02-03T00:00:00.000Z',
      })
      .set('Authorization', `Bearer ${tokenA}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.items).toHaveLength(1);
    expect(listRes.body.data.items[0].id).toBe(rev1.id);

    // Cancel Revision 1
    const cancelRes = await request(app)
      .post(`${API_ROUTES.revisions}/${rev1.id}/cancel`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('cancelled');
  });

  describe('Automatic revision creation on task completion', () => {
    it('creates Revision 1 (+1 day) when transitioning from todo or in_progress to completed, and avoids duplicates on reopen/recomplete', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-03-01T10:00:00.000Z'));

      // 1. todo -> completed creates Revision 1 for +1 day
      const t1Res = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Auto Rev Task 1', status: 'todo' });
      expect(t1Res.status).toBe(201);
      const t1Id = t1Res.body.data.id as string;

      const complete1 = await request(app)
        .patch(`${API_ROUTES.tasks}/${t1Id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(complete1.status).toBe(200);

      const list1 = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId: t1Id })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(list1.status).toBe(200);
      expect(list1.body.data.items).toHaveLength(1);
      expect(list1.body.data.items[0]).toMatchObject({
        taskId: t1Id,
        revisionNumber: 1,
        intervalDays: 1,
        scheduledDate: '2026-03-02T10:00:00.000Z',
        status: 'pending',
      });

      // Ownership isolation: User B cannot see User A's auto-created revision
      const listB = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId: t1Id })
        .set('Authorization', `Bearer ${tokenB}`);
      expect(listB.status).toBe(200);
      expect(listB.body.data.items).toHaveLength(0);

      // 2. Updating an already-completed task does not create another schedule
      const updateCompleted = await request(app)
        .patch(`${API_ROUTES.tasks}/${t1Id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Auto Rev Task 1 Edited', status: 'completed' });
      expect(updateCompleted.status).toBe(200);

      // 3. Reopening a completed task does not create another schedule
      const reopen = await request(app)
        .patch(`${API_ROUTES.tasks}/${t1Id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'todo' });
      expect(reopen.status).toBe(200);

      // 4. Re-completing after reopen does not duplicate existing schedule
      const recomplete = await request(app)
        .patch(`${API_ROUTES.tasks}/${t1Id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(recomplete.status).toBe(200);

      const listAfterRecomplete = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId: t1Id })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listAfterRecomplete.body.data.items).toHaveLength(1);

      // 5. in_progress -> completed creates Revision 1
      const t2Res = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'In Progress Task', status: 'in_progress' });
      const t2Id = t2Res.body.data.id as string;

      const complete2 = await request(app)
        .patch(`${API_ROUTES.tasks}/${t2Id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(complete2.status).toBe(200);

      const list2 = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId: t2Id })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(list2.body.data.items).toHaveLength(1);
      expect(list2.body.data.items[0].revisionNumber).toBe(1);
    });

    it('leaves manually created active revision schedule unchanged when task is completed and propagates scheduling errors', async () => {
      const tRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Manual Rev Task', status: 'todo' });
      const taskId = tRes.body.data.id as string;

      const manualRes = await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId, startDate: '2026-04-01T09:00:00.000Z' });
      expect(manualRes.status).toBe(201);

      const completeRes = await request(app)
        .patch(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(completeRes.status).toBe(200);

      const listRes = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(listRes.body.data.items).toHaveLength(1);
      expect(listRes.body.data.items[0].id).toBe(manualRes.body.data.id);
      expect(listRes.body.data.items[0].scheduledDate).toBe('2026-04-02T09:00:00.000Z');

      // Error propagation when revision creation fails
      const tFailRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Failure Task', status: 'todo' });
      const failTaskId = tFailRes.body.data.id as string;

      vi.spyOn(revisionRepository, 'create').mockRejectedValueOnce(new Error('DB write error'));
      const failComplete = await request(app)
        .patch(`${API_ROUTES.tasks}/${failTaskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      expect(failComplete.status).toBe(500);
    });

    it('calculates next revision from actual completion date even when completed late', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-05-01T08:00:00.000Z'));

      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Late Revision Task', status: 'todo' });
      const taskId = taskRes.body.data.id as string;

      const rev1Res = await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId, startDate: '2026-05-01T08:00:00.000Z' });
      expect(rev1Res.body.data.scheduledDate).toBe('2026-05-02T08:00:00.000Z');

      // Complete Revision 1 five days late on May 7 -> Revision 2 must be May 9 (+2 days from May 7)
      vi.setSystemTime(new Date('2026-05-07T14:30:00.000Z'));
      const r1Complete = await request(app)
        .post(`${API_ROUTES.revisions}/${rev1Res.body.data.id}/complete`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(r1Complete.status).toBe(200);
      expect(r1Complete.body.data.nextRevision).toMatchObject({
        revisionNumber: 2,
        intervalDays: 3,
        scheduledDate: '2026-05-09T14:30:00.000Z',
      });
    });

    it('supports snoozing and rescheduling without changing task completedAt', async () => {
      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Snooze Target Task', status: 'todo' });
      const taskId = taskRes.body.data.id as string;

      const completedRes = await request(app)
        .patch(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });
      const originalCompletedAt = completedRes.body.data.completedAt as string;

      const listRes = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId })
        .set('Authorization', `Bearer ${tokenA}`);
      const rev = listRes.body.data.items[0];
      const originalScheduled = new Date(rev.scheduledDate as string).getTime();

      const snoozeRes = await request(app)
        .post(`${API_ROUTES.revisions}/${rev.id}/reschedule`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ snoozeDays: 3 });
      expect(snoozeRes.status).toBe(200);
      expect(new Date(snoozeRes.body.data.scheduledDate as string).getTime()).toBe(
        originalScheduled + 3 * 24 * 60 * 60 * 1000,
      );

      const rescheduleRes = await request(app)
        .post(`${API_ROUTES.revisions}/${rev.id}/reschedule`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ scheduledDate: '2026-08-15T12:00:00.000Z' });
      expect(rescheduleRes.status).toBe(200);
      expect(rescheduleRes.body.data.scheduledDate).toBe('2026-08-15T12:00:00.000Z');

      const taskCheck = await request(app)
        .get(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(taskCheck.body.data.completedAt).toBe(originalCompletedAt);
    });

    it('cancels pending revisions when a task is deleted', async () => {
      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Delete Cleanup Task', status: 'todo' });
      const taskId = taskRes.body.data.id as string;

      await request(app)
        .patch(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ status: 'completed' });

      const delRes = await request(app)
        .delete(`${API_ROUTES.tasks}/${taskId}`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(delRes.status).toBe(200);

      const pendingList = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId, status: 'pending' })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(pendingList.body.data.items).toHaveLength(0);

      const cancelledList = await request(app)
        .get(API_ROUTES.revisions)
        .query({ taskId, status: 'cancelled' })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(cancelledList.body.data.items).toHaveLength(1);
    });

    it('validates, sorts, and applies custom revision intervals without rewriting existing schedules', async () => {
      // Duplicate intervals rejected
      const dupRes = await request(app)
        .patch(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          timezone: 'UTC',
          theme: 'system',
          revisionIntervals: [1, 3, 3],
          dailySummaryEnabled: false,
          dailySummaryTime: '09:00',
          notificationsEnabled: true,
        });
      expect(dupRes.status).toBe(400);

      // Unsorted valid intervals are sorted ascending
      const prefRes = await request(app)
        .patch(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          timezone: 'UTC',
          theme: 'system',
          revisionIntervals: [14, 2, 5],
          dailySummaryEnabled: false,
          dailySummaryTime: '09:00',
          notificationsEnabled: true,
        });
      expect(prefRes.status).toBe(200);
      expect(prefRes.body.data.revisionIntervals).toEqual([2, 5, 14]);

      const taskRes = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Custom Interval Task', status: 'todo' });
      const taskId = taskRes.body.data.id as string;

      const rev1Res = await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId, startDate: '2026-06-01T00:00:00.000Z' });
      expect(rev1Res.status).toBe(201);
      expect(rev1Res.body.data.intervalDays).toBe(2);
      expect(rev1Res.body.data.scheduledDate).toBe('2026-06-03T00:00:00.000Z');

      // Change preferences again; existing schedule keeps its [2, 5, 14] snapshot
      await request(app)
        .patch(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({
          timezone: 'UTC',
          theme: 'system',
          revisionIntervals: [1, 10],
          dailySummaryEnabled: false,
          dailySummaryTime: '09:00',
          notificationsEnabled: true,
        });

      const compRes = await request(app)
        .post(`${API_ROUTES.revisions}/${rev1Res.body.data.id}/complete`)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(compRes.status).toBe(200);
      expect(compRes.body.data.nextRevision.intervalDays).toBe(5);
    });

    it('filters revisions by search term', async () => {
      const t1 = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Graph Traversal', status: 'todo' });
      const t2 = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'SQL Indexing', status: 'todo' });

      await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId: t1.body.data.id });
      await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId: t2.body.data.id });

      const searchRes = await request(app)
        .get(API_ROUTES.revisions)
        .query({ search: 'Graph' })
        .set('Authorization', `Bearer ${tokenA}`);
      expect(searchRes.status).toBe(200);
      expect(searchRes.body.data.items).toHaveLength(1);
      expect(searchRes.body.data.items[0].sourceTitle).toBe('Graph Traversal');
    });

    it('preserves explicit custom [1, 3, 7, 15, 30] and migrates legacy-default users without rewriting existing schedules', async () => {
      // 1. Existing legacy user (no revisionIntervalsCustomized flag) with an existing schedule
      const task1Res = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Pre-migration Task', status: 'todo' });
      const userId = task1Res.body.data.userId as string;
      const existingRev = await RevisionModel.create({
        userId,
        sourceType: 'task',
        taskId: task1Res.body.data.id,
        roadmapNodeId: null,
        sourceTitle: 'Pre-migration Task',
        revisionNumber: 1,
        intervalDays: 1,
        scheduledDate: new Date('2026-07-02T00:00:00.000Z'),
        status: 'pending',
        completedAt: null,
        scheduleFinished: false,
        intervalsSnapshot: [1, 3, 7, 15, 30],
      });

      // Simulate legacy DB user record lacking revisionIntervalsCustomized
      await UserModel.updateOne(
        { _id: userId },
        {
          $set: { 'preferences.revisionIntervals': [1, 3, 7, 15, 30] },
          $unset: { revisionIntervalsCustomized: '' },
        },
      );

      // Scheduling a new task triggers migration to [1, 3, 7, 28, 90]
      const task2Res = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Migrated Default Task', status: 'todo' });
      const migratedRevRes = await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId: task2Res.body.data.id });
      expect(migratedRevRes.status).toBe(201);
      expect(migratedRevRes.body.data.intervalsSnapshot).toEqual([1, 3, 7, 28, 90]);

      const prefAfterMigration = await request(app)
        .get(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${tokenA}`);
      expect(prefAfterMigration.body.data.revisionIntervals).toEqual([1, 3, 7, 28, 90]);

      // Pre-existing revision schedule retains its original intervalsSnapshot
      const unchangedExisting = await RevisionModel.findById(existingRev._id);
      expect(unchangedExisting?.intervalsSnapshot).toEqual([1, 3, 7, 15, 30]);

      // 2. Explicitly saving [1, 3, 7, 15, 30] marks it customized and preserves it
      const customLegacySave = await request(app)
        .patch(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ revisionIntervals: [1, 3, 7, 15, 30] });
      expect(customLegacySave.status).toBe(200);
      expect(customLegacySave.body.data.revisionIntervals).toEqual([1, 3, 7, 15, 30]);

      const task3Res = await request(app)
        .post(API_ROUTES.tasks)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ title: 'Explicit Legacy Custom Task', status: 'todo' });
      const explicitCustomRevRes = await request(app)
        .post(API_ROUTES.revisions)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ taskId: task3Res.body.data.id });
      expect(explicitCustomRevRes.status).toBe(201);
      expect(explicitCustomRevRes.body.data.intervalsSnapshot).toEqual([1, 3, 7, 15, 30]);
    });
  });
});
