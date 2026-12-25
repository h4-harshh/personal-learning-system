import type { Roadmap } from '@pls/shared-types';
import type { CreateRoadmapInput, UpdateRoadmapInput } from '@pls/shared-validation';
import { withOptionalTransaction } from '../config/database.js';
import { toRoadmapDto } from '../models/roadmap.model.js';
import { noteRepository } from '../repositories/note.repository.js';
import { roadmapNodeRepository } from '../repositories/roadmap-node.repository.js';
import { roadmapRepository } from '../repositories/roadmap.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId } from '../utils/object-id.js';

export const roadmapService = {
  async list(userIdRaw: string): Promise<Roadmap[]> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const docs = await roadmapRepository.findAllByUser(userId);
    return docs.map(toRoadmapDto);
  },

  async getById(userIdRaw: string, roadmapIdRaw: string): Promise<Roadmap> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const roadmapId = assertValidObjectId(roadmapIdRaw, 'roadmapId');
    const doc = await roadmapRepository.findByIdAndUser(roadmapId, userId);
    if (!doc) {
      throw new AppError(404, 'ROADMAP_NOT_FOUND', 'Roadmap not found');
    }
    return toRoadmapDto(doc);
  },

  async create(userIdRaw: string, input: CreateRoadmapInput): Promise<Roadmap> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const doc = await roadmapRepository.create({
      userId,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      ...(input.category !== undefined ? { category: input.category } : {}),
      ...(input.color !== undefined ? { color: input.color } : {}),
      status: input.status ?? 'active',
    });
    return toRoadmapDto(doc);
  },

  async update(
    userIdRaw: string,
    roadmapIdRaw: string,
    input: UpdateRoadmapInput,
  ): Promise<Roadmap> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const roadmapId = assertValidObjectId(roadmapIdRaw, 'roadmapId');

    const existing = await roadmapRepository.findByIdAndUser(roadmapId, userId);
    if (!existing) {
      throw new AppError(404, 'ROADMAP_NOT_FOUND', 'Roadmap not found');
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.title !== undefined) setFields['title'] = input.title;
    if (input.status !== undefined) setFields['status'] = input.status;

    if (input.description === null) unsetFields['description'] = 1;
    else if (input.description !== undefined) setFields['description'] = input.description;

    if (input.category === null) unsetFields['category'] = 1;
    else if (input.category !== undefined) setFields['category'] = input.category;

    if (input.color === null) unsetFields['color'] = 1;
    else if (input.color !== undefined) setFields['color'] = input.color;

    if (Object.keys(setFields).length === 0 && Object.keys(unsetFields).length === 0) {
      return toRoadmapDto(existing);
    }

    const updated = await roadmapRepository.updateByIdAndUser(
      roadmapId,
      userId,
      setFields,
      unsetFields,
    );
    if (!updated) {
      throw new AppError(404, 'ROADMAP_NOT_FOUND', 'Roadmap not found');
    }
    return toRoadmapDto(updated);
  },

  async delete(userIdRaw: string, roadmapIdRaw: string): Promise<{ deleted: boolean; id: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const roadmapId = assertValidObjectId(roadmapIdRaw, 'roadmapId');

    return withOptionalTransaction(async (session) => {
      const existing = await roadmapRepository.findByIdAndUser(roadmapId, userId, session);
      if (!existing) {
        throw new AppError(404, 'ROADMAP_NOT_FOUND', 'Roadmap not found');
      }

      const nodes = await roadmapNodeRepository.findAllByRoadmapAndUser(roadmapId, userId, session);
      const nodeIds = nodes.map((n) => n._id);

      await taskRepository.removeRoadmapNodeReferences(userId, nodeIds, session);
      await noteRepository.cleanupOnRoadmapNodesDelete(userId, nodeIds, session);
      await roadmapNodeRepository.deleteAllByRoadmapAndUser(roadmapId, userId, session);
      await roadmapRepository.deleteByIdAndUser(roadmapId, userId, session);

      return { deleted: true, id: roadmapId.toString() };
    });
  },
};
