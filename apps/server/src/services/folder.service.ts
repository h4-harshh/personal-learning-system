import type { Folder, FolderTreeNode } from '@pls/shared-types';
import type { CreateFolderInput, UpdateFolderInput } from '@pls/shared-validation';
import type { Types } from 'mongoose';
import { withOptionalTransaction } from '../config/database.js';
import { toFolderDto } from '../models/folder.model.js';
import { folderRepository } from '../repositories/folder.repository.js';
import { noteRepository } from '../repositories/note.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId } from '../utils/object-id.js';

const MAX_FOLDER_DEPTH = 50;

function buildFolderTree(folders: Folder[]): FolderTreeNode[] {
  const nodeMap = new Map<string, FolderTreeNode>();
  const roots: FolderTreeNode[] = [];

  for (const folder of folders) {
    nodeMap.set(folder.id, { ...folder, children: [] });
  }

  for (const folder of folders) {
    const node = nodeMap.get(folder.id);
    if (!node) continue;

    if (folder.parentId) {
      const parent = nodeMap.get(folder.parentId);
      if (parent) {
        parent.children.push(node);
        continue;
      }
    }
    roots.push(node);
  }

  return roots;
}

async function assertNoCircularParent(
  userId: Types.ObjectId,
  folderId: Types.ObjectId,
  candidateParentId: Types.ObjectId,
): Promise<void> {
  if (folderId.equals(candidateParentId)) {
    throw new AppError(400, 'CIRCULAR_REFERENCE', 'A folder cannot be its own parent');
  }

  let currentId: Types.ObjectId | null = candidateParentId;
  const visited = new Set<string>([folderId.toString()]);
  let depth = 0;

  while (currentId) {
    if (depth >= MAX_FOLDER_DEPTH) {
      throw new AppError(400, 'HIERARCHY_TOO_DEEP', 'Folder hierarchy exceeds maximum depth');
    }
    const key = currentId.toString();
    if (visited.has(key)) {
      throw new AppError(400, 'CIRCULAR_REFERENCE', 'Circular folder hierarchy detected');
    }
    visited.add(key);

    const parent = await folderRepository.findByIdAndUser(currentId, userId);
    if (!parent) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Parent folder not found');
    }

    currentId = parent.parentId;
    depth += 1;
  }
}

export const folderService = {
  async list(userIdRaw: string): Promise<Folder[]> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const docs = await folderRepository.findAllByUser(userId);
    return docs.map(toFolderDto);
  },

  async listTree(userIdRaw: string): Promise<FolderTreeNode[]> {
    const folders = await this.list(userIdRaw);
    return buildFolderTree(folders);
  },

  async getById(userIdRaw: string, folderIdRaw: string): Promise<Folder> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const folderId = assertValidObjectId(folderIdRaw, 'folderId');
    const doc = await folderRepository.findByIdAndUser(folderId, userId);
    if (!doc) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Folder not found');
    }
    return toFolderDto(doc);
  },

  async create(userIdRaw: string, input: CreateFolderInput): Promise<Folder> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    let parentId: Types.ObjectId | null = null;

    if (input.parentId) {
      parentId = assertValidObjectId(input.parentId, 'parentId');
      const parent = await folderRepository.findByIdAndUser(parentId, userId);
      if (!parent) {
        throw new AppError(404, 'FOLDER_NOT_FOUND', 'Parent folder not found');
      }
    }

    const doc = await folderRepository.create({
      userId,
      name: input.name,
      ...(input.description !== undefined ? { description: input.description } : {}),
      parentId,
      ...(input.color !== undefined ? { color: input.color } : {}),
      ...(input.icon !== undefined ? { icon: input.icon } : {}),
      position: input.position ?? 0,
    });

    return toFolderDto(doc);
  },

  async update(
    userIdRaw: string,
    folderIdRaw: string,
    input: UpdateFolderInput,
  ): Promise<Folder> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const folderId = assertValidObjectId(folderIdRaw, 'folderId');

    const existing = await folderRepository.findByIdAndUser(folderId, userId);
    if (!existing) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Folder not found');
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.name !== undefined) setFields['name'] = input.name;
    if (input.position !== undefined) setFields['position'] = input.position;

    if (input.description === null) unsetFields['description'] = 1;
    else if (input.description !== undefined) setFields['description'] = input.description;

    if (input.color === null) unsetFields['color'] = 1;
    else if (input.color !== undefined) setFields['color'] = input.color;

    if (input.icon === null) unsetFields['icon'] = 1;
    else if (input.icon !== undefined) setFields['icon'] = input.icon;

    if (input.parentId !== undefined) {
      if (input.parentId === null) {
        setFields['parentId'] = null;
      } else {
        const candidateParentId = assertValidObjectId(input.parentId, 'parentId');
        await assertNoCircularParent(userId, folderId, candidateParentId);
        setFields['parentId'] = candidateParentId;
      }
    }

    if (Object.keys(setFields).length === 0 && Object.keys(unsetFields).length === 0) {
      return toFolderDto(existing);
    }

    const updated = await folderRepository.updateByIdAndUser(
      folderId,
      userId,
      setFields,
      unsetFields,
    );
    if (!updated) {
      throw new AppError(404, 'FOLDER_NOT_FOUND', 'Folder not found');
    }

    return toFolderDto(updated);
  },

  async delete(userIdRaw: string, folderIdRaw: string): Promise<{ deleted: boolean; id: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const folderId = assertValidObjectId(folderIdRaw, 'folderId');

    return withOptionalTransaction(async (session) => {
      const existing = await folderRepository.findByIdAndUser(folderId, userId, session);
      if (!existing) {
        throw new AppError(404, 'FOLDER_NOT_FOUND', 'Folder not found');
      }

      // Safe policy: promote child folders to deleted folder's parent and unlink from tasks/notes without deleting them
      await folderRepository.reparentChildren(userId, folderId, existing.parentId, session);
      await taskRepository.removeFolderReference(userId, folderId, session);
      await noteRepository.removeFolderReference(userId, folderId, session);
      await folderRepository.deleteByIdAndUser(folderId, userId, session);

      return { deleted: true, id: folderId.toString() };
    });
  },
};
