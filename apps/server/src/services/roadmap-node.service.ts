import type { RoadmapNode, RoadmapNodeTree } from '@pls/shared-types';
import type {
  CreateRoadmapNodeInput,
  MoveRoadmapNodeInput,
  UpdateRoadmapNodeInput,
} from '@pls/shared-validation';
import type { Types } from 'mongoose';
import { withOptionalTransaction } from '../config/database.js';
import { toRoadmapNodeDto } from '../models/roadmap-node.model.js';
import { noteRepository } from '../repositories/note.repository.js';
import { roadmapNodeRepository } from '../repositories/roadmap-node.repository.js';
import { roadmapRepository } from '../repositories/roadmap.repository.js';
import { taskRepository } from '../repositories/task.repository.js';
import { AppError } from '../utils/app-error.js';
import { assertValidObjectId } from '../utils/object-id.js';

const MAX_NODE_DEPTH = 100;

function buildNodeTree(nodes: RoadmapNode[]): RoadmapNodeTree[] {
  const map = new Map<string, RoadmapNodeTree>();
  const roots: RoadmapNodeTree[] = [];

  for (const node of nodes) {
    map.set(node.id, { ...node, children: [] });
  }

  for (const node of nodes) {
    const treeNode = map.get(node.id);
    if (!treeNode) continue;

    if (node.parentId) {
      const parent = map.get(node.parentId);
      if (parent) {
        parent.children.push(treeNode);
        continue;
      }
    }
    roots.push(treeNode);
  }

  return roots;
}

async function assertValidParentNode(
  userId: Types.ObjectId,
  roadmapId: Types.ObjectId,
  nodeId: Types.ObjectId | null,
  candidateParentId: Types.ObjectId,
): Promise<void> {
  if (nodeId && nodeId.equals(candidateParentId)) {
    throw new AppError(400, 'CIRCULAR_REFERENCE', 'A roadmap topic cannot be its own parent');
  }

  let currentId: Types.ObjectId | null = candidateParentId;
  const visited = new Set<string>(nodeId ? [nodeId.toString()] : []);
  let depth = 0;

  while (currentId) {
    if (depth >= MAX_NODE_DEPTH) {
      throw new AppError(400, 'HIERARCHY_TOO_DEEP', 'Roadmap hierarchy exceeds maximum depth');
    }
    const key = currentId.toString();
    if (visited.has(key)) {
      throw new AppError(400, 'CIRCULAR_REFERENCE', 'Circular roadmap hierarchy detected');
    }
    visited.add(key);

    const parent = await roadmapNodeRepository.findByIdAndUser(currentId, userId);
    if (!parent) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Parent roadmap topic not found');
    }
    if (!parent.roadmapId.equals(roadmapId)) {
      throw new AppError(
        400,
        'INVALID_REFERENCE',
        'Parent topic must belong to the same roadmap',
      );
    }

    currentId = parent.parentId;
    depth += 1;
  }
}

export const roadmapNodeService = {
  async getTree(userIdRaw: string, roadmapIdRaw: string): Promise<RoadmapNodeTree[]> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const roadmapId = assertValidObjectId(roadmapIdRaw, 'roadmapId');

    const roadmap = await roadmapRepository.findByIdAndUser(roadmapId, userId);
    if (!roadmap) {
      throw new AppError(404, 'ROADMAP_NOT_FOUND', 'Roadmap not found');
    }

    const docs = await roadmapNodeRepository.findAllByRoadmapAndUser(roadmapId, userId);
    return buildNodeTree(docs.map(toRoadmapNodeDto));
  },

  async create(
    userIdRaw: string,
    roadmapIdRaw: string,
    input: CreateRoadmapNodeInput,
  ): Promise<RoadmapNode> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const roadmapId = assertValidObjectId(roadmapIdRaw, 'roadmapId');

    const roadmap = await roadmapRepository.findByIdAndUser(roadmapId, userId);
    if (!roadmap) {
      throw new AppError(404, 'ROADMAP_NOT_FOUND', 'Roadmap not found');
    }

    let parentId: Types.ObjectId | null = null;
    if (input.parentId) {
      parentId = assertValidObjectId(input.parentId, 'parentId');
      await assertValidParentNode(userId, roadmapId, null, parentId);
    }

    const doc = await roadmapNodeRepository.create({
      userId,
      roadmapId,
      title: input.title,
      ...(input.description !== undefined ? { description: input.description } : {}),
      parentId,
      type: input.type ?? 'topic',
      status: input.status ?? 'not_started',
      position: input.position ?? 0,
      estimatedDurationMinutes: input.estimatedDurationMinutes ?? null,
    });

    return toRoadmapNodeDto(doc);
  },

  async update(
    userIdRaw: string,
    nodeIdRaw: string,
    input: UpdateRoadmapNodeInput,
  ): Promise<RoadmapNode> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const nodeId = assertValidObjectId(nodeIdRaw, 'nodeId');

    const existing = await roadmapNodeRepository.findByIdAndUser(nodeId, userId);
    if (!existing) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
    }

    const setFields: Record<string, unknown> = {};
    const unsetFields: Record<string, 1> = {};

    if (input.title !== undefined) setFields['title'] = input.title;
    if (input.type !== undefined) setFields['type'] = input.type;
    if (input.status !== undefined) setFields['status'] = input.status;
    if (input.position !== undefined) setFields['position'] = input.position;
    if (input.estimatedDurationMinutes !== undefined) {
      setFields['estimatedDurationMinutes'] = input.estimatedDurationMinutes;
    }

    if (input.description === null) unsetFields['description'] = 1;
    else if (input.description !== undefined) setFields['description'] = input.description;

    if (Object.keys(setFields).length === 0 && Object.keys(unsetFields).length === 0) {
      return toRoadmapNodeDto(existing);
    }

    const updated = await roadmapNodeRepository.updateByIdAndUser(
      nodeId,
      userId,
      setFields,
      unsetFields,
    );
    if (!updated) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
    }
    return toRoadmapNodeDto(updated);
  },

  async move(
    userIdRaw: string,
    nodeIdRaw: string,
    input: MoveRoadmapNodeInput,
  ): Promise<RoadmapNode> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const nodeId = assertValidObjectId(nodeIdRaw, 'nodeId');

    const existing = await roadmapNodeRepository.findByIdAndUser(nodeId, userId);
    if (!existing) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
    }

    const setFields: Record<string, unknown> = {
      position: input.position,
    };

    if (input.parentId !== undefined) {
      if (input.parentId === null) {
        setFields['parentId'] = null;
      } else {
        const candidateParentId = assertValidObjectId(input.parentId, 'parentId');
        await assertValidParentNode(userId, existing.roadmapId, nodeId, candidateParentId);
        setFields['parentId'] = candidateParentId;
      }
    }

    const updated = await roadmapNodeRepository.updateByIdAndUser(nodeId, userId, setFields, {});
    if (!updated) {
      throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
    }
    return toRoadmapNodeDto(updated);
  },

  async delete(userIdRaw: string, nodeIdRaw: string): Promise<{ deleted: boolean; id: string }> {
    const userId = assertValidObjectId(userIdRaw, 'userId');
    const nodeId = assertValidObjectId(nodeIdRaw, 'nodeId');

    return withOptionalTransaction(async (session) => {
      const existing = await roadmapNodeRepository.findByIdAndUser(nodeId, userId, session);
      if (!existing) {
        throw new AppError(404, 'ROADMAP_NODE_NOT_FOUND', 'Roadmap topic not found');
      }

      const allNodes = await roadmapNodeRepository.findAllByRoadmapAndUser(
        existing.roadmapId,
        userId,
        session,
      );
      const childrenByParent = new Map<string, Types.ObjectId[]>();
      for (const node of allNodes) {
        if (node.parentId) {
          const key = node.parentId.toString();
          const list = childrenByParent.get(key) ?? [];
          list.push(node._id);
          childrenByParent.set(key, list);
        }
      }

      const toDelete: Types.ObjectId[] = [];
      const queue: Types.ObjectId[] = [nodeId];
      const seen = new Set<string>([nodeId.toString()]);

      while (queue.length > 0) {
        const current = queue.shift()!;
        toDelete.push(current);
        const children = childrenByParent.get(current.toString()) ?? [];
        for (const childId of children) {
          const childKey = childId.toString();
          if (!seen.has(childKey)) {
            seen.add(childKey);
            queue.push(childId);
          }
        }
      }

      await taskRepository.removeRoadmapNodeReferences(userId, toDelete, session);
      await noteRepository.cleanupOnRoadmapNodesDelete(userId, toDelete, session);
      await roadmapNodeRepository.deleteManyByIdsAndUser(toDelete, userId, session);

      return { deleted: true, id: nodeId.toString() };
    });
  },
};
