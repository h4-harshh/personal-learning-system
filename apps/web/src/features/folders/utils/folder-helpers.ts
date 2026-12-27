import type { Folder, FolderTreeNode } from '@pls/shared-types';
import {
  BookOpen,
  Briefcase,
  Code2,
  Folder as FolderIcon,
  Layers,
  Star,
  Target,
  type LucideIcon,
} from 'lucide-react';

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

export const FOLDER_ICON_OPTIONS: Array<{ value: string; label: string; icon: LucideIcon }> = [
  { value: 'folder', label: 'Folder', icon: FolderIcon },
  { value: 'book', label: 'Study', icon: BookOpen },
  { value: 'code', label: 'Code', icon: Code2 },
  { value: 'briefcase', label: 'Work', icon: Briefcase },
  { value: 'layers', label: 'Projects', icon: Layers },
  { value: 'target', label: 'Goals', icon: Target },
  { value: 'star', label: 'Starred', icon: Star },
];

export function getFolderIconComponent(iconName?: string): LucideIcon {
  const match = FOLDER_ICON_OPTIONS.find((opt) => opt.value === iconName);
  return match ? match.icon : FolderIcon;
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

export function buildTreeFromFolders(folders: Folder[]): FolderTreeNode[] {
  const map = new Map<string, FolderTreeNode>();
  const roots: FolderTreeNode[] = [];

  for (const folder of folders) {
    map.set(folder.id, { ...folder, children: [] });
  }

  for (const folder of folders) {
    const node = map.get(folder.id);
    if (!node) continue;
    if (folder.parentId) {
      const parent = map.get(folder.parentId);
      if (parent) {
        parent.children.push(node);
        continue;
      }
    }
    roots.push(node);
  }

  return roots;
}
