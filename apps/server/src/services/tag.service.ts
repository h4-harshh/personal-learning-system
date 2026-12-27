import type { Tag } from '@pls/shared-types';
import type { CreateTagInput, UpdateTagInput } from '@pls/shared-validation';
import { withOptionalTransaction } from '../config/database.js';
import { toTagDto } from '../models/tag.model.js';
import { noteRepository } from '../repositories/note.repository.js';
import { tagRepository } from '../repositories/tag.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId } from '../utils/object-id.js';

function normalizeTagName(name: string): string {
  return name.trim().toLowerCase();
}

export const tagService = {
  async list(userIdRaw: string): Promise<Tag[]> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const docs = await tagRepository.findAllByUser(userId);
    return docs.map(toTagDto);
  },

  async create(userIdRaw: string, input: CreateTagInput): Promise<Tag> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const normalizedName = normalizeTagName(input.name);

    const existing = await tagRepository.findByNormalizedName(userId, normalizedName);
    if (existing) {
      throw new AppError(409, 'TAG_ALREADY_EXISTS', 'A tag with this name already exists');
    }

    const doc = await tagRepository.create({
      userId,
      name: input.name.trim(),
      normalizedName,
      ...(input.color !== undefined ? { color: input.color } : {}),
    });

    return toTagDto(doc);
  },

  async update(userIdRaw: string, tagIdRaw: string, input: UpdateTagInput): Promise<Tag> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const tagId = assertValidObjectId(tagIdRaw, 'tagId');

    const existing = await tagRepository.findByIdAndUser(tagId, userId);
    if (!existing) {
      throw new AppError(404, 'TAG_NOT_FOUND', 'Tag not found');
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.name !== undefined) {
      const normalizedName = normalizeTagName(input.name);
      const conflict = await tagRepository.findByNormalizedName(userId, normalizedName);
      if (conflict && !conflict._id.equals(tagId)) {
        throw new AppError(409, 'TAG_ALREADY_EXISTS', 'A tag with this name already exists');
      }
      setFields['name'] = input.name.trim();
      setFields['normalizedName'] = normalizedName;
    }

    if (input.color === null) unsetFields['color'] = 1;
    else if (input.color !== undefined) setFields['color'] = input.color;

    if (Object.keys(setFields).length === 0 && Object.keys(unsetFields).length === 0) {
      return toTagDto(existing);
    }

    const updated = await tagRepository.updateByIdAndUser(tagId, userId, setFields, unsetFields);
    if (!updated) {
      throw new AppError(404, 'TAG_NOT_FOUND', 'Tag not found');
    }

    return toTagDto(updated);
  },

  async delete(userIdRaw: string, tagIdRaw: string): Promise<{ deleted: boolean; id: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const tagId = assertValidObjectId(tagIdRaw, 'tagId');

    return withOptionalTransaction(async (session) => {
      const deleted = await tagRepository.deleteByIdAndUser(tagId, userId, session);
      if (!deleted) {
        throw new AppError(404, 'TAG_NOT_FOUND', 'Tag not found');
      }

      await taskRepository.removeTagReference(userId, tagId, session);
      await noteRepository.removeTagReference(userId, tagId, session);
      return { deleted: true, id: tagId.toString() };
    });
  },
};
