import type { Note, Roadmap, Task } from '@pls/shared-types';

export const GLOBAL_SEARCH_DEBOUNCE_MS = 300;
export const GLOBAL_SEARCH_LIMIT = 5;

export interface GlobalSearchResults {
  tasks: Task[];
  roadmaps: Roadmap[];
  notes: Note[];
  fromCache: boolean;
}

export function normalizeSearchQuery(raw: string): string {
  return raw.trim();
}

export function shouldExecuteGlobalSearch(normalizedQuery: string): boolean {
  return normalizedQuery.length > 0;
}

export function filterMatchingRoadmaps(
  roadmaps: Roadmap[],
  query: string,
  limit = GLOBAL_SEARCH_LIMIT,
): Roadmap[] {
  const qLower = query.trim().toLowerCase();
  if (!qLower) return [];
  return roadmaps
    .filter(
      (r) =>
        r.title.toLowerCase().includes(qLower) ||
        (r.description ?? '').toLowerCase().includes(qLower),
    )
    .slice(0, limit);
}

export function filterGlobalSearchOffline(
  cached: { tasks: Task[]; roadmaps: Roadmap[]; notes: Note[] },
  query: string,
  limit = GLOBAL_SEARCH_LIMIT,
): GlobalSearchResults {
  const qLower = query.trim().toLowerCase();
  if (!qLower) {
    return { tasks: [], roadmaps: [], notes: [], fromCache: true };
  }

  const tasks = cached.tasks
    .filter(
      (t) =>
        t.title.toLowerCase().includes(qLower) ||
        (t.description ?? '').toLowerCase().includes(qLower),
    )
    .slice(0, limit);

  const roadmaps = filterMatchingRoadmaps(cached.roadmaps, qLower, limit);

  const notes = cached.notes
    .filter(
      (n) =>
        n.title.toLowerCase().includes(qLower) || n.content.toLowerCase().includes(qLower),
    )
    .slice(0, limit);

  return {
    tasks,
    roadmaps,
    notes,
    fromCache: true,
  };
}

export function hasGlobalSearchResults(results: GlobalSearchResults | undefined): boolean {
  if (!results) return false;
  return (
    results.tasks.length > 0 || results.roadmaps.length > 0 || results.notes.length > 0
  );
}
