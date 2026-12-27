import type { RoadmapNodeTree } from '@pls/shared-types';

export interface ProgressStats {
  completed: number;
  total: number;
  percentage: number;
}

export function flattenRoadmapTree(
  nodes: RoadmapNodeTree[],
  depth = 0,
): Array<{ node: RoadmapNodeTree; depth: number }> {
  const result: Array<{ node: RoadmapNodeTree; depth: number }> = [];
  for (const node of nodes) {
    result.push({ node, depth });
    if (node.children.length > 0) {
      result.push(...flattenRoadmapTree(node.children, depth + 1));
    }
  }
  return result;
}

export function calculateRoadmapProgress(tree: RoadmapNodeTree[]): ProgressStats {
  const flat = flattenRoadmapTree(tree);
  const seen = new Set<string>();
  let completed = 0;
  let total = 0;

  for (const { node } of flat) {
    if (seen.has(node.id)) continue;
    seen.add(node.id);
    total += 1;
    if (node.status === 'completed') {
      completed += 1;
    }
  }

  const percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { completed, total, percentage };
}

export function calculateNodeSubtreeProgress(node: RoadmapNodeTree): ProgressStats {
  if (node.children.length === 0) {
    const done = node.status === 'completed' ? 1 : 0;
    return { completed: done, total: 1, percentage: done * 100 };
  }

  return calculateRoadmapProgress(node.children);
}

export function getDescendantNodeIds(tree: RoadmapNodeTree[], rootId: string): Set<string> {
  const flat = flattenRoadmapTree(tree);
  const target = flat.find(({ node }) => node.id === rootId)?.node;
  const excluded = new Set<string>([rootId]);

  if (!target) {
    return excluded;
  }

  const stack = [...target.children];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (!excluded.has(current.id)) {
      excluded.add(current.id);
      stack.push(...current.children);
    }
  }

  return excluded;
}

export function getNodeAncestors(
  tree: RoadmapNodeTree[],
  targetId: string,
): RoadmapNodeTree[] {
  const flat = flattenRoadmapTree(tree);
  const map = new Map(flat.map(({ node }) => [node.id, node]));
  const chain: RoadmapNodeTree[] = [];
  const visited = new Set<string>();

  let current = map.get(targetId);
  while (current && !visited.has(current.id)) {
    visited.add(current.id);
    chain.unshift(current);
    current = current.parentId ? map.get(current.parentId) : undefined;
  }

  return chain;
}

export function findSiblings(
  tree: RoadmapNodeTree[],
  parentId: string | null,
): RoadmapNodeTree[] {
  if (!parentId) {
    return tree;
  }
  const flat = flattenRoadmapTree(tree);
  return flat.find(({ node }) => node.id === parentId)?.node.children ?? [];
}
