import mongoose, { Types } from 'mongoose';
import { AppError } from './app-error.js';

export function assertValidObjectId(id: string, label = 'identifier'): Types.ObjectId {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, 'INVALID_IDENTIFIER', `Invalid ${label}: ${id}`);
  }
  return new Types.ObjectId(id);
}

export function dedupeObjectIds(ids: string[], label = 'identifier'): Types.ObjectId[] {
  const seen = new Set<string>();
  const result: Types.ObjectId[] = [];
  for (const id of ids) {
    const objectId = assertValidObjectId(id, label);
    const normalized = objectId.toString();
    if (!seen.has(normalized)) {
      seen.add(normalized);
      result.push(objectId);
    }
  }
  return result;
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
