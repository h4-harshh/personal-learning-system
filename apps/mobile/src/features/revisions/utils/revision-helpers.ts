import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { Revision } from '@pls/shared-types';
import { userPreferencesSchema } from '@pls/shared-validation';
import { getDayBoundaries } from '../../../utils/date-boundaries';

export type RevisionTab = 'today' | 'upcoming' | 'overdue' | 'completed' | 'all';

export function getRevisionTotalSteps(revision: Revision): number {
  return revision.intervalsSnapshot && revision.intervalsSnapshot.length > 0
    ? revision.intervalsSnapshot.length
    : DEFAULT_REVISION_SCHEDULE_INTERVALS.length;
}

export function filterRevisionsByTab(
  revisions: Revision[],
  tab: RevisionTab,
  timeZone = 'UTC',
  now = new Date(),
): Revision[] {
  const boundaries = getDayBoundaries(timeZone, now);

  switch (tab) {
    case 'today':
      return revisions.filter(
        (r) =>
          r.status === 'pending' &&
          r.scheduledDate >= boundaries.startOfTodayIso &&
          r.scheduledDate <= boundaries.endOfTodayIso,
      );
    case 'overdue':
      return revisions.filter(
        (r) => r.status === 'pending' && r.scheduledDate < boundaries.startOfTodayIso,
      );
    case 'upcoming':
      return revisions.filter(
        (r) => r.status === 'pending' && r.scheduledDate > boundaries.endOfTodayIso,
      );
    case 'completed':
      return revisions.filter((r) => r.status === 'completed');
    case 'all':
    default:
      return revisions;
  }
}

export function parseRevisionIntervalsInput(
  raw: string,
): { ok: true; intervals: number[] } | { ok: false; error: string } {
  const parts = raw
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (parts.length === 0) {
    return { ok: false, error: 'Enter at least one interval in days (e.g. 1, 3, 7, 28, 90).' };
  }

  const parsed: number[] = [];
  for (const part of parts) {
    if (!/^\d+$/.test(part)) {
      return { ok: false, error: `"${part}" is not a valid positive integer.` };
    }
    parsed.push(Number(part));
  }

  const result = userPreferencesSchema.shape.revisionIntervals.safeParse(parsed);
  if (!result.success) {
    return {
      ok: false,
      error: result.error.issues[0]?.message ?? 'Invalid revision intervals.',
    };
  }

  return {
    ok: true,
    intervals: [...result.data].sort((a, b) => a - b),
  };
}
