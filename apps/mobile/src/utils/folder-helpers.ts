import type { Ionicons } from '@expo/vector-icons';
import type { Folder, FolderTreeNode } from '@pls/shared-types';

export const PRESET_COLORS = [
  '#4f46e5',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#71717a',
] as const;

export const FOLDER_ICON_OPTIONS: Array<{
  value: string;
  label: string;
  ionicon: keyof typeof Ionicons.glyphMap;
}> = [
  { value: 'folder', label: 'Folder', ionicon: 'folder-outline' },
  { value: 'book', label: 'Study', ionicon: 'book-outline' },
  { value: 'code', label: 'Code', ionicon: 'code-slash-outline' },
  { value: 'briefcase', label: 'Work', ionicon: 'briefcase-outline' },
  { value: 'layers', label: 'Projects', ionicon: 'layers-outline' },
  { value: 'target', label: 'Goals', ionicon: 'locate-outline' },
  { value: 'star', label: 'Starred', ionicon: 'star-outline' },
];

export function getFolderIonicon(iconName?: string): keyof typeof Ionicons.glyphMap {
  const match = FOLDER_ICON_OPTIONS.find((opt) => opt.value === iconName);
  return match ? match.ionicon : 'folder-outline';
}

export function getDescendantIds(folders: Folder[], rootId: string): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const folder of folders) {
    if (folder.parentId) {
      const list = childrenByParent.get(folder.parentId) ?? [];
      list.push(folder.id);
      childrenByParent.set(folder.parentId, list);
    }
  }

  const excluded = new Set<string>([rootId]);
  const queue: string[] = [rootId];

  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const childId of childrenByParent.get(current) ?? []) {
      if (!excluded.has(childId)) {
        excluded.add(childId);
        queue.push(childId);
      }
    }
  }

  return excluded;
}

export function getFolderBreadcrumbs(folders: Folder[], folderId: string): Folder[] {
  const map = new Map(folders.map((f) => [f.id, f]));
  const chain: Folder[] = [];
  const visited = new Set<string>();
  let currentId: string | null = folderId;

  while (currentId && !visited.has(currentId)) {
    visited.add(currentId);
    const folder = map.get(currentId);
    if (!folder) break;
    chain.unshift(folder);
    currentId = folder.parentId;
  }

  return chain;
}

export function flattenFolderTree(
  nodes: FolderTreeNode[],
  depth = 0,
): Array<{ folder: FolderTreeNode; depth: number }> {
  const result: Array<{ folder: FolderTreeNode; depth: number }> = [];
  for (const node of nodes) {
    result.push({ folder: node, depth });
    if (node.children.length > 0) {
      result.push(...flattenFolderTree(node.children, depth + 1));
    }
  }
  return result;
}
