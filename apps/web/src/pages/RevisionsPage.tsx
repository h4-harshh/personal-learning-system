import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { Revision, RevisionSourceType } from '@pls/shared-types';
import {
  CalendarClock,
  CheckCircle2,
  Clock,
  Plus,
  RotateCcw,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import { ExportMenuButton } from '../features/import-export/components/ExportMenuButton';
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  Select,
  cn,
} from '../components/ui';
import { resolveSafeTimeZone } from '../features/calendar/utils/calendar-dates';
import { CreateRevisionDialog } from '../features/revisions/components/CreateRevisionDialog';
import { RevisionDetailDialog } from '../features/revisions/components/RevisionDetailDialog';
import {
  useCancelRevision,
  useCompleteRevision,
  useRescheduleRevision,
  useRevisionsList,
} from '../features/revisions/hooks/useRevisions';
import {
  formatTaskDueDate,
  getDayBoundaries,
} from '../features/tasks/utils/date-boundaries';
import { getErrorMessage } from '../lib/error';
import { useAuthStore } from '../store/auth';

type RevisionTab = 'all' | 'today' | 'overdue' | 'upcoming' | 'completed';

const TABS: { id: RevisionTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
];

export function RevisionsPage() {
  const user = useAuthStore((s) => s.user);
  const timeZone = resolveSafeTimeZone(user?.preferences.timezone);
  const boundaries = useMemo(() => getDayBoundaries(timeZone), [timeZone]);
  const endOfYesterdayIso = useMemo(
    () => new Date(new Date(boundaries.startOfTodayIso).getTime() - 1).toISOString(),
    [boundaries.startOfTodayIso],
  );

  const [tab, setTab] = useState<RevisionTab>('today');
  const [sourceType, setSourceType] = useState<RevisionSourceType | ''>('');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedRevision, setSelectedRevision] = useState<Revision | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const query = useMemo(() => {
    const trimmedSearch = search.trim();
    const base = {
      page,
      limit: 20,
      ...(sourceType ? { sourceType } : {}),
      ...(trimmedSearch ? { search: trimmedSearch } : {}),
    };
    if (tab === 'all') {
      return {
        ...base,
        sortBy: 'scheduledDate' as const,
        sortOrder,
      };
    }
    if (tab === 'today') {
      return {
        ...base,
        status: 'pending' as const,
        dueAfter: boundaries.startOfTodayIso,
        dueBefore: boundaries.endOfTodayIso,
        sortBy: 'scheduledDate' as const,
        sortOrder,
      };
    }
    if (tab === 'overdue') {
      return {
        ...base,
        status: 'pending' as const,
        dueBefore: endOfYesterdayIso,
        sortBy: 'scheduledDate' as const,
        sortOrder,
      };
    }
    if (tab === 'upcoming') {
      return {
        ...base,
        status: 'pending' as const,
        dueAfter: boundaries.startOfTomorrowIso,
        sortBy: 'scheduledDate' as const,
        sortOrder,
      };
    }
    return {
      ...base,
      status: 'completed' as const,
      sortBy: 'completedAt' as const,
      sortOrder: 'desc' as const,
    };
  }, [tab, page, sourceType, search, sortOrder, boundaries, endOfYesterdayIso]);

  const listQuery = useRevisionsList(query);
  const completeMutation = useCompleteRevision();
  const cancelMutation = useCancelRevision();
  const rescheduleMutation = useRescheduleRevision();

  const items = listQuery.data?.items ?? [];
  const meta = listQuery.data?.meta;

  async function handleComplete(revision: Revision) {
    const res = await completeMutation.mutateAsync(revision.id);
    if (res.scheduleFinished) {
      const total =
        res.completedRevision.intervalsSnapshot?.length || DEFAULT_REVISION_SCHEDULE_INTERVALS.length;
      setFeedback(
        `Completed final revision (${res.completedRevision.revisionNumber}/${total}) for "${revision.sourceTitle}".`,
      );
    } else if (res.nextRevision) {
      setFeedback(
        `Completed Revision ${revision.revisionNumber}. Revision ${res.nextRevision.revisionNumber} scheduled for ${formatTaskDueDate(res.nextRevision.scheduledDate, timeZone)}.`,
      );
    }
  }

  async function handleCancel(revision: Revision) {
    await cancelMutation.mutateAsync(revision.id);
    setFeedback(`Cancelled revision schedule for "${revision.sourceTitle}".`);
  }

  async function handleSnooze(revision: Revision, days: number) {
    const updated = await rescheduleMutation.mutateAsync({
      id: revision.id,
      input: { snoozeDays: days },
    });
    setFeedback(
      `Snoozed "${revision.sourceTitle}" to ${formatTaskDueDate(updated.scheduledDate, timeZone)}.`,
    );
  }

  return (
    <PageContainer
      title="Revision Reminders"
      description="Spaced-repetition schedule at 1, 3, 7, 28, and 90 days."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenuButton dataType="revisions" />
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Schedule Revision</span>
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Tabs & Filters */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div
            role="tablist"
            aria-label="Revision views"
            className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => {
                  setTab(t.id);
                  setPage(1);
                }}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  tab === t.id
                    ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <Input
                aria-label="Search revisions"
                placeholder="Search revisions..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-8"
              />
            </div>

            <div className="w-40">
              <Select
                aria-label="Filter revisions by source"
                value={sourceType}
                onChange={(e) => {
                  setSourceType(e.target.value as RevisionSourceType | '');
                  setPage(1);
                }}
                options={[
                  { value: '', label: 'All sources' },
                  { value: 'task', label: 'Tasks' },
                  { value: 'roadmap_node', label: 'Roadmap Topics' },
                ]}
              />
            </div>

            {tab !== 'completed' ? (
              <div className="w-36">
                <Select
                  aria-label="Sort revisions"
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as 'asc' | 'desc')}
                  options={[
                    { value: 'asc', label: 'Earliest first' },
                    { value: 'desc', label: 'Latest first' },
                  ]}
                />
              </div>
            ) : null}
          </div>
        </div>

        {feedback ? (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{feedback}</span>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss notification"
              className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : null}

        {listQuery.isLoading ? (
          <LoadingState label="Loading revisions..." />
        ) : listQuery.isError ? (
          <ErrorState
            message={getErrorMessage(listQuery.error, 'Failed to load revisions')}
            onRetry={() => void listQuery.refetch()}
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<RotateCcw className="h-5 w-5" aria-hidden="true" />}
            title={`No ${tab} revisions`}
            description="Schedule a revision on a task or roadmap topic to build long-term retention."
            action={
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Schedule Revision</span>
              </Button>
            }
          />
        ) : (
          <div className="space-y-2">
            {items.map((rev) => (
              <div
                key={rev.id}
                className="flex flex-col gap-3 rounded-xl border border-zinc-200/80 bg-white p-3.5 dark:border-zinc-800/80 dark:bg-zinc-900/70 sm:flex-row sm:items-center sm:justify-between"
              >
                <button
                  type="button"
                  onClick={() => setSelectedRevision(rev)}
                  className="min-w-0 flex-1 text-left cursor-pointer"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <RotateCcw className="h-3.5 w-3.5 text-violet-600 dark:text-violet-400" aria-hidden="true" />
                    <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {rev.sourceTitle}
                    </span>
                    <Badge variant="default">
                      Rev {rev.revisionNumber}/
                      {rev.intervalsSnapshot?.length || DEFAULT_REVISION_SCHEDULE_INTERVALS.length}
                    </Badge>
                    <Badge variant="outline">
                      {rev.sourceType === 'task' ? 'Task' : 'Topic'}
                    </Badge>
                    {rev.taskPriority ? (
                      <Badge variant="outline">{rev.taskPriority}</Badge>
                    ) : null}
                    {tab === 'overdue' ? <Badge variant="danger">Overdue</Badge> : null}
                    {rev.scheduleFinished ? <Badge variant="success">Finished</Badge> : null}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {rev.status === 'completed' && rev.completedAt
                        ? `Completed ${formatTaskDueDate(rev.completedAt, timeZone)}`
                        : `Scheduled ${formatTaskDueDate(rev.scheduledDate, timeZone)}`}
                    </span>
                  </div>
                </button>

                {rev.status === 'pending' ? (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleSnooze(rev, 1)}
                      disabled={rescheduleMutation.isPending}
                      aria-label={`Snooze revision for ${rev.sourceTitle}`}
                    >
                      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>+1d</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => void handleCancel(rev)}
                      disabled={cancelMutation.isPending}
                      aria-label={`Cancel revision for ${rev.sourceTitle}`}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Cancel</span>
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => void handleComplete(rev)}
                      disabled={completeMutation.isPending}
                      aria-label={`Complete revision for ${rev.sourceTitle}`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Complete</span>
                    </Button>
                  </div>
                ) : null}
              </div>
            ))}

            {meta && meta.totalPages > 1 ? (
              <div className="flex items-center justify-between pt-2">
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-xs text-zinc-500">
                  Page {page} of {meta.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={page >= meta.totalPages}
                  onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                >
                  Next
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <CreateRevisionDialog open={createOpen} onClose={() => setCreateOpen(false)} />
      <RevisionDetailDialog
        revision={selectedRevision}
        onClose={() => setSelectedRevision(null)}
        timeZone={timeZone}
      />
    </PageContainer>
  );
}
