import { API_ROUTES } from '@pls/config';
import ExcelJS from 'exceljs';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from './app.js';
import { RevisionModel } from './models/revision.model.js';
import { RoadmapNodeModel } from './models/roadmap-node.model.js';
import { RoadmapModel } from './models/roadmap.model.js';
import { TaskModel } from './models/task.model.js';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './test/db-helper.js';

describe('CSV/Excel Import & Export (Milestone 4.9)', () => {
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
    vi.restoreAllMocks();
    await clearTestDatabase();
    tokenA = await registerUser('User A', 'imp-a@example.com');
    tokenB = await registerUser('User B', 'imp-b@example.com');
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it('downloads CSV and XLSX import templates', async () => {
    const csvRes = await request(app)
      .get(`${API_ROUTES.importExport}/template?format=csv`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('roadmap,section,topic,subtopic,taskTitle');

    const xlsxRes = await request(app)
      .get(`${API_ROUTES.importExport}/template?format=xlsx`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(xlsxRes.status).toBe(200);
    expect(xlsxRes.headers['content-type']).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
  });

  it('previews and imports a valid CSV learning plan creating roadmap, hierarchy, and linked tasks', async () => {
    const csv = [
      'roadmap,section,topic,subtopic,taskTitle,description,priority,status,dueDate,estimatedMinutes',
      'Backend Mastery,Databases,MongoDB,Indexing,Create compound index,Cover queries,high,todo,2026-12-30,45',
      'Backend Mastery,Databases,MongoDB,,Review aggregation pipeline,Practice $match,medium,completed,2026-12-29,30',
    ].join('\n');

    const previewRes = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(csv, 'utf8'), 'plan.csv');

    expect(previewRes.status).toBe(200);
    expect(previewRes.body.data.valid).toBe(true);
    expect(previewRes.body.data.summary).toEqual({
      roadmapsToCreate: 1,
      topicsToCreate: 3,
      tasksToCreate: 2,
      duplicateCount: 0,
    });

    const confirmRes = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(csv, 'utf8'), 'plan.csv');

    expect(confirmRes.status).toBe(201);
    expect(confirmRes.body.data).toEqual({
      createdRoadmaps: 1,
      createdTopics: 3,
      createdTasks: 2,
      skippedDuplicates: 0,
    });

    // Verify roadmap & tasks exist for User A and auto-revision was created for the completed task
    const tasksRes = await request(app)
      .get(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tasksRes.body.data.items).toHaveLength(2);

    const revRes = await request(app)
      .get(API_ROUTES.revisions)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(revRes.body.data.items).toHaveLength(1);
    expect(revRes.body.data.items[0].sourceTitle).toBe('Review aggregation pipeline');
  });

  it('previews and imports a valid XLSX file and rejects invalid rows and formulas', async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Plan');
    sheet.addRow(['roadmap', 'topic', 'taskTitle', 'priority', 'dueDate']);
    sheet.addRow(['ML Systems', 'Transformers', 'Study Attention', 'urgent', '2026-12-31']);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const okConfirm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', buf, 'plan.xlsx');
    expect(okConfirm.status).toBe(201);
    expect(okConfirm.body.data.createdTasks).toBe(1);

    // Invalid CSV with formula injection, bad priority, and orphan subtopic
    const badCsv = [
      'roadmap,topic,subtopic,taskTitle,priority,dueDate',
      ',,OrphanSub,=CMD(),invalid_prio,not-a-date',
    ].join('\n');

    const badPreview = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(badCsv, 'utf8'), 'bad.csv');

    expect(badPreview.status).toBe(200);
    expect(badPreview.body.data.valid).toBe(false);
    expect(badPreview.body.data.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ row: 2, column: 'taskTitle', message: 'Spreadsheet formulas are not allowed' }),
        expect.objectContaining({ row: 2, column: 'roadmap' }),
        expect.objectContaining({ row: 2, column: 'priority' }),
        expect.objectContaining({ row: 2, column: 'dueDate' }),
      ]),
    );

    const badConfirm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(badCsv, 'utf8'), 'bad.csv');
    expect(badConfirm.status).toBe(400);

    // Unsupported file type
    const txtRes = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from('hello', 'utf8'), 'notes.txt');
    expect(txtRes.status).toBe(400);
    expect(txtRes.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
  });

  it('detects duplicates, supports skipDuplicates, and rolls back on failure', async () => {
    await request(app)
      .post(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Existing Task' });

    const dupCsv = [
      'taskTitle,priority',
      'Existing Task,high',
      'Brand New Task,low',
      'Brand New Task,low',
    ].join('\n');

    const preview = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(dupCsv, 'utf8'), 'dups.csv');
    expect(preview.body.data.duplicates).toHaveLength(2);

    const rejectConfirm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(dupCsv, 'utf8'), 'dups.csv');
    expect(rejectConfirm.status).toBe(409);

    const skipConfirm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm?skipDuplicates=true`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(dupCsv, 'utf8'), 'dups.csv');
    expect(skipConfirm.status).toBe(201);
    expect(skipConfirm.body.data).toEqual({
      createdRoadmaps: 0,
      createdTopics: 0,
      createdTasks: 1,
      skippedDuplicates: 2,
    });

    // Simulate failure mid-import and verify rollback leaves no partial roadmap/nodes/tasks
    const rollbackCsv = [
      'roadmap,topic,taskTitle',
      'Rollback Roadmap,Topic A,Rollback Task',
    ].join('\n');

    vi.spyOn(TaskModel, 'create').mockRejectedValueOnce(new Error('Simulated DB failure'));
    const failRes = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(rollbackCsv, 'utf8'), 'rollback.csv');
    expect(failRes.status).toBe(500);

    const leftRoadmaps = await RoadmapModel.find({ title: 'Rollback Roadmap' }).exec();
    const leftNodes = await RoadmapNodeModel.find({ title: 'Topic A' }).exec();
    expect(leftRoadmaps).toHaveLength(0);
    expect(leftNodes).toHaveLength(0);
  });

  it('exports tasks, roadmaps, notes, and revisions in CSV/XLSX with formula-injection protection and ownership isolation', async () => {
    const taskA = await request(app)
      .post(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: '=HYPERLINK("http://evil.com","Click")', priority: 'high' });
    await request(app)
      .post(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ title: 'User B Secret Task' });

    await request(app)
      .post(API_ROUTES.notes)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Note A', content: '+cmd', taskId: taskA.body.data.id });

    await request(app)
      .post(API_ROUTES.revisions)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ taskId: taskA.body.data.id });

    const tasksCsv = await request(app)
      .get(`${API_ROUTES.importExport}/export?type=tasks&format=csv`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tasksCsv.status).toBe(200);
    expect(tasksCsv.text).toContain("'=HYPERLINK");
    expect(tasksCsv.text).not.toContain('User B Secret Task');

    const notesCsv = await request(app)
      .get(`${API_ROUTES.importExport}/export?type=notes&format=csv`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(notesCsv.status).toBe(200);
    expect(notesCsv.text).toContain("'+cmd");

    const revXlsx = await request(app)
      .get(`${API_ROUTES.importExport}/export?type=revisions&format=xlsx`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(revXlsx.status).toBe(200);

    const rmXlsx = await request(app)
      .get(`${API_ROUTES.importExport}/export?type=roadmaps&format=xlsx`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(rmXlsx.status).toBe(200);
  });

  it('reuses existing roadmap sections/topics without duplicating them and distinguishes identical titles under different parents', async () => {
    const rmRes = await request(app)
      .post(API_ROUTES.roadmaps)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Systems' });
    const rmId = rmRes.body.data.id as string;

    const sec1 = await request(app)
      .post(`${API_ROUTES.roadmaps}/${rmId}/nodes`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Consensus', type: 'section', position: 0 });
    await request(app)
      .post(`${API_ROUTES.roadmaps}/${rmId}/nodes`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Storage', type: 'section', position: 1 });

    // Existing topic "Overview" under Consensus
    await request(app)
      .post(`${API_ROUTES.roadmaps}/${rmId}/nodes`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Overview', type: 'topic', parentId: sec1.body.data.id, position: 0 });

    const csv = [
      'roadmap,section,topic,taskTitle',
      'Systems,Consensus,Overview,Consensus Overview Task',
      'Systems,Storage,Overview,Storage Overview Task',
    ].join('\n');

    const preview = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(csv, 'utf8'), 'existing-rm.csv');

    expect(preview.status).toBe(200);
    expect(preview.body.data.valid).toBe(true);
    // Only Storage -> Overview is genuinely new (Consensus, Storage, and Consensus -> Overview already exist)
    expect(preview.body.data.summary).toEqual({
      roadmapsToCreate: 0,
      topicsToCreate: 1,
      tasksToCreate: 2,
      duplicateCount: 0,
    });

    const confirm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(csv, 'utf8'), 'existing-rm.csv');
    expect(confirm.status).toBe(201);
    expect(confirm.body.data).toEqual({
      createdRoadmaps: 0,
      createdTopics: 1,
      createdTasks: 2,
      skippedDuplicates: 0,
    });

    const nodes = await RoadmapNodeModel.find({ roadmapId: rmId }).lean().exec();
    expect(nodes).toHaveLength(4); // 2 sections + 2 distinct "Overview" topics
  });

  it('supports roadmap export -> import round-trip and task export -> import relationship preservation', async () => {
    const folderRes = await request(app)
      .post(API_ROUTES.folders)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Core' });
    const tagRes = await request(app)
      .post(API_ROUTES.tags)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'exam' });

    const rmRes = await request(app)
      .post(API_ROUTES.roadmaps)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Algorithms', description: 'Core algos', category: 'CS', color: '#4f46e5' });
    const rmId = rmRes.body.data.id as string;

    const secRes = await request(app)
      .post(`${API_ROUTES.roadmaps}/${rmId}/nodes`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Graphs', type: 'section', position: 0 });
    const topicRes = await request(app)
      .post(`${API_ROUTES.roadmaps}/${rmId}/nodes`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'BFS', type: 'topic', parentId: secRes.body.data.id, position: 0 });

    const taskRes = await request(app)
      .post(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        title: 'Solve Shortest Path',
        description: '- Read problem\n- Write BFS',
        priority: 'high',
        status: 'in_progress',
        startDate: '2026-12-28T09:00:00.000Z',
        dueDate: '2026-12-30T17:00:00.000Z',
        folderIds: [folderRes.body.data.id],
        tagIds: [tagRes.body.data.id],
        roadmapNodeIds: [topicRes.body.data.id],
        estimatedDurationMinutes: 40,
      });
    expect(taskRes.status).toBe(201);

    // Export roadmaps CSV & tasks CSV
    const rmExport = await request(app)
      .get(`${API_ROUTES.importExport}/export?type=roadmaps&format=csv`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(rmExport.status).toBe(200);
    expect(rmExport.text).toContain('roadmapDescription');
    expect(rmExport.text).toContain('parentId');

    const taskExport = await request(app)
      .get(`${API_ROUTES.importExport}/export?type=tasks&format=csv`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(taskExport.status).toBe(200);
    // Markdown bullet list should NOT be prefixed with apostrophe
    expect(taskExport.text).not.toContain("'- Read problem");
    expect(taskExport.text).toContain('- Read problem');

    // Delete original task, re-import exported tasks CSV, and verify relationships are preserved
    await TaskModel.deleteMany({ _id: taskRes.body.data.id }).exec();
    const reimportTasks = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(taskExport.text, 'utf8'), 'tasks-export.csv');
    expect(reimportTasks.status).toBe(201);
    expect(reimportTasks.body.data.createdTasks).toBe(1);

    const restoredTasks = await TaskModel.find({ title: 'Solve Shortest Path' }).lean().exec();
    expect(restoredTasks).toHaveLength(1);
    expect(restoredTasks[0]!.folderIds.map((id) => id.toString())).toEqual([folderRes.body.data.id]);
    expect(restoredTasks[0]!.tagIds.map((id) => id.toString())).toEqual([tagRes.body.data.id]);
    expect(restoredTasks[0]!.roadmapNodeIds.map((id) => id.toString())).toEqual([topicRes.body.data.id]);

    // Delete original roadmap & nodes, re-import exported roadmaps CSV, and verify hierarchy
    await RoadmapNodeModel.deleteMany({ roadmapId: rmId }).exec();
    await RoadmapModel.deleteMany({ _id: rmId }).exec();

    const reimportRm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(rmExport.text, 'utf8'), 'roadmaps-export.csv');
    expect(reimportRm.status).toBe(201);
    expect(reimportRm.body.data.createdRoadmaps).toBe(1);
    expect(reimportRm.body.data.createdTopics).toBe(2);

    const restoredNodes = await RoadmapNodeModel.find({}).lean().exec();
    const restoredSec = restoredNodes.find((n) => n.title === 'Graphs');
    const restoredTopic = restoredNodes.find((n) => n.title === 'BFS');
    expect(restoredTopic?.parentId?.toString()).toBe(restoredSec?._id.toString());
  });

  it('rejects notes exports, cleans up auto-created revisions on rollback, preserves Markdown bullets, and parses Excel dates', async () => {
    // 1. Notes export rejected when uploaded
    const notesCsv = 'id,title,content,linkedTask,linkedTopic\n1,My Note,Hello,Task 1,';
    const notesPreview = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(notesCsv, 'utf8'), 'notes-export.csv');
    expect(notesPreview.status).toBe(200);
    expect(notesPreview.body.data.valid).toBe(false);
    expect(notesPreview.body.data.errors[0].message).toContain('Notes exports are read-only');

    // 2. Pre-existing revision is preserved while failed import's auto-created revision is rolled back
    const existingTask = await request(app)
      .post(API_ROUTES.tasks)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ title: 'Existing Completed', status: 'todo' });
    expect(existingTask.status).toBe(201);
    const completeExisting = await request(app)
      .patch(`${API_ROUTES.tasks}/${existingTask.body.data.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'completed' });
    expect(completeExisting.status).toBe(200);

    const failCsv = [
      'taskTitle,description,status',
      'Row 1 Completed,- Read chapter 2,completed',
      'Row 2 Boom,- Read chapter 3,todo',
    ].join('\n');

    const origCreate = TaskModel.create.bind(TaskModel);
    let callCount = 0;
    vi.spyOn(TaskModel, 'create').mockImplementation((async (...args: unknown[]) => {
      callCount += 1;
      if (callCount === 2) {
        throw new Error('Second row failure');
      }
      return origCreate(...(args as Parameters<typeof TaskModel.create>));
    }) as typeof TaskModel.create);

    const failConfirm = await request(app)
      .post(`${API_ROUTES.importExport}/import/confirm`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', Buffer.from(failCsv, 'utf8'), 'fail-rev.csv');
    expect(failConfirm.status).toBe(500);

    const remainingRevs = await RevisionModel.find({}).lean().exec();
    expect(remainingRevs).toHaveLength(1);
    expect(remainingRevs[0]!.sourceTitle).toBe('Existing Completed');

    vi.restoreAllMocks();

    // 3. Excel date-only vs datetime preservation + Markdown bullet acceptance
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Plan');
    sheet.addRow(['taskTitle', 'description', 'dueDate']);
    sheet.addRow(['Bullet Task', '- Read chapter 2', new Date('2026-12-30T00:00:00.000Z')]);
    sheet.addRow(['Timed Task', '- Read chapter 3', new Date('2026-12-31T14:30:00.000Z')]);
    const buf = Buffer.from(await wb.xlsx.writeBuffer());

    const xlsxPreview = await request(app)
      .post(`${API_ROUTES.importExport}/import/preview`)
      .set('Authorization', `Bearer ${tokenA}`)
      .attach('file', buf, 'dates.xlsx');
    expect(xlsxPreview.status).toBe(200);
    expect(xlsxPreview.body.data.valid).toBe(true);
    expect(xlsxPreview.body.data.rows[0].dueDate).toBe('2026-12-30T09:00:00.000Z');
    expect(xlsxPreview.body.data.rows[1].dueDate).toBe('2026-12-31T14:30:00.000Z');
  });
});
