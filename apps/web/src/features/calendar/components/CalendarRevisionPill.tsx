import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { Revision } from '@pls/shared-types';
import { RotateCcw } from 'lucide-react';
import { cn } from '../../../components/ui';
import { formatTaskTimeOnly } from '../utils/calendar-dates';

export interface CalendarRevisionPillProps {
  revision: Revision;
  timeZone: string;
  nowIso: string;
  showTime?: boolean;
  onSelect: (revision: Revision) => void;
}

export function CalendarRevisionPill({
  revision,
  timeZone,
  nowIso,
  showTime = false,
  onSelect,
}: CalendarRevisionPillProps) {
  const totalRevisions =
    revision.intervalsSnapshot?.length || DEFAULT_REVISION_SCHEDULE_INTERVALS.length;
  const isCompleted = revision.status === 'completed';
  const isOverdue = !isCompleted && revision.status === 'pending' && revision.scheduledDate < nowIso;
  const timeLabel = showTime ? formatTaskTimeOnly(revision.scheduledDate, timeZone) : '';

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(revision);
      }}
      data-testid={`calendar-revision-${revision.id}`}
      className={cn(
        'group flex w-full items-center gap-1.5 rounded-md border px-1.5 py-1 text-left text-[11px] transition-colors cursor-pointer',
        isCompleted
          ? 'border-violet-200/60 bg-violet-50/40 text-violet-400 line-through dark:border-violet-800/50 dark:bg-violet-950/20 dark:text-violet-500'
          : isOverdue
            ? 'border-rose-300 bg-violet-50 text-rose-900 hover:border-rose-400 dark:border-rose-500/40 dark:bg-violet-950/40 dark:text-rose-200'
            : 'border-violet-200 bg-violet-50/80 text-violet-900 hover:border-violet-300 hover:bg-violet-100/70 dark:border-violet-500/30 dark:bg-violet-500/15 dark:text-violet-200 dark:hover:border-violet-400/50',
      )}
      title={`Rev ${revision.revisionNumber}/${totalRevisions}: ${revision.sourceTitle}`}
    >
      <RotateCcw className="h-3 w-3 shrink-0 text-violet-600 dark:text-violet-400" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate font-medium">
        Rev {revision.revisionNumber}: {revision.sourceTitle}
      </span>
      {timeLabel ? (
        <span className="shrink-0 text-[10px] text-violet-500 dark:text-violet-400">
          {timeLabel}
        </span>
      ) : null}
    </button>
  );
}
