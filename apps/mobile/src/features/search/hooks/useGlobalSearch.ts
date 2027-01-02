import type { Note, Roadmap, Task } from '@pls/shared-types';
import { useQuery } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { getOfflineDb } from '../../offline/db/offline-db';
import { getCachedEntities } from '../../offline/db/offline-repository';
import { getActiveUserId } from '../../offline/hooks/offline-query-helpers';
import { useSyncStore } from '../../offline/store/sync-store';
import {
  filterGlobalSearchOffline,
  filterMatchingRoadmaps,
  GLOBAL_SEARCH_LIMIT,
  type GlobalSearchResults,
  normalizeSearchQuery,
  shouldExecuteGlobalSearch,
} from '../utils/global-search-helpers';

export const globalSearchKeys = {
  all: ['global-search'] as const,
  query: (query: string, isOnline: boolean) =>
    [...globalSearchKeys.all, query, isOnline] as const,
};

async function searchCachedEntities(query: string): Promise<GlobalSearchResults> {
  const userId = getActiveUserId();
  if (!userId) {
    return { tasks: [], roadmaps: [], notes: [], fromCache: true };
  }
  const db = await getOfflineDb();
  const [tasksCached, roadmapsCached, notesCached] = await Promise.all([
    getCachedEntities<Task>(db, userId, 'task'),
    getCachedEntities<Roadmap>(db, userId, 'roadmap'),
    getCachedEntities<Note>(db, userId, 'note'),
  ]);
  return filterGlobalSearchOffline(
    {
      tasks: tasksCached.items,
      roadmaps: roadmapsCached.items,
      notes: notesCached.items,
    },
    query,
    GLOBAL_SEARCH_LIMIT,
  );
}

export function useGlobalSearch(rawDebouncedQuery: string, enabled: boolean) {
  const isOnline = useSyncStore((s) => s.isOnline);
  const normalized = normalizeSearchQuery(rawDebouncedQuery);
  const canRun = enabled && shouldExecuteGlobalSearch(normalized);

  return useQuery({
    queryKey: globalSearchKeys.query(normalized, isOnline),
    enabled: canRun,
    queryFn: async (): Promise<GlobalSearchResults> => {
      if (isOnline) {
        try {
          const [tasksRes, roadmapsRes, notesRes] = await Promise.all([
            apiClient.listTasks({ search: normalized, limit: GLOBAL_SEARCH_LIMIT }),
            apiClient.listRoadmaps(),
            apiClient.listNotes({ search: normalized, limit: GLOBAL_SEARCH_LIMIT }),
          ]);
          return {
            tasks: tasksRes.data.items,
            roadmaps: filterMatchingRoadmaps(
              roadmapsRes.data,
              normalized,
              GLOBAL_SEARCH_LIMIT,
            ),
            notes: notesRes.data.items,
            fromCache: false,
          };
        } catch (err) {
          if (!(err instanceof NetworkRequestError)) {
            throw err;
          }
        }
      }

      return searchCachedEntities(normalized);
    },
  });
}
