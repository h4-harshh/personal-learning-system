import { DEFAULT_REVISION_SCHEDULE_INTERVALS } from '@pls/config';
import type { Revision } from '@pls/shared-types';
import { CalendarClock, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, Dialog, Input } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { buildDueDateIsoForDateKey, getCalendarDateKey } from '../../calendar/utils/calendar-dates';
import { formatTaskDueDate } from '../../tasks/utils/date-boundaries';
import {
  useCancelRevision,
  useCompleteRevision,
  useRescheduleRevision,
  useRevisionsList,
} from '../hooks/useRevisions';

export interface RevisionDetailDialogProps {
  revision: Revision | null;
  onClose: () => void;
  timeZone: string;
}

export function RevisionDetailDialog({
  revision,
  onClose,
  timeZone,
}: RevisionDetailDialogProps) {
  const completeMutation = useCompleteRevision();
  const cancelMutation = useCancelRevision();
  const rescheduleMutation = useRescheduleRevision();
  const [rescheduleDate, setRescheduleDate] = useState('');

  useEffect(() => {
    if (revision) {
      try {
        setRescheduleDate(getCalendarDateKey(revision.scheduledDate, timeZone));
      } catch {
        setRescheduleDate('');
      }
    }
  }, [revision, timeZone]);

  const historyQuery = useRevisionsList(
    revision
      ? {
          page: 1,
          limit: 20,
          ...(revision.taskId ? { taskId: revision.taskId } : {}),
          ...(revision.roadmapNodeId ? { roadmapNodeId: revision.roadmapNodeId } : {}),
          sortBy: 'revisionNumber',
          sortOrder: 'asc',
        }
      : { page: 1, limit: 1 },
    { enabled: Boolean(revision) },
  );

  if (!revision) return null;

  const totalRevisions =
    revision.intervalsSnapshot?.length || DEFAULT_REVISION_SCHEDULE_INTERVALS.length;
  const isPending = revision.status === 'pending';
  const isOverdue = isPending && revision.scheduledDate < new Date().toISOString();
  const isBusy =
    completeMutation.isPending || cancelMutation.isPending || rescheduleMutation.isPending;
  const mutationError =
    completeMutation.error ?? cancelMutation.error ?? rescheduleMutation.error;
  const historyItems = (historyQuery.data?.items ?? []).filter(
    (item) =>
      (revision.taskId && item.taskId === revision.taskId) ||
      (revision.roadmapNodeId && item.roadmapNodeId === revision.roadmapNodeId),
  );

  async function handleComplete() {
    if (!revision) return;
    await completeMutation.mutateAsync(revision.id);
    onClose();
  }

  async function handleCancel() {
    if (!revision) return;
    await cancelMutation.mutateAsync(revision.id);
    onClose();
  }

  async function handleSnooze(days: number) {
    if (!revision) return;
    await rescheduleMutation.mutateAsync({ id: revision.id, input: { snoozeDays: days } });
    onClose();
  }

  async function handleRescheduleDate() {
    if (!revision || !rescheduleDate) return;
    await rescheduleMutation.mutateAsync({
      id: revision.id,
      input: { scheduledDate: buildDueDateIsoForDateKey(rescheduleDate, timeZone) },
    });
    onClose();
  }

  return (
    <Dialog
      open={Boolean(revision)}
      onClose={onClose}
      title={revision.sourceTitle}
      description={`Spaced-repetition Revision ${revision.revisionNumber} of ${totalRevisions}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>
              Revision {revision.revisionNumber}/{totalRevisions}
            </span>
          </Badge>
          <Badge variant="outline">
            {revision.sourceType === 'task' ? 'Task' : 'Roadmap Topic'}
          </Badge>
          {revision.status === 'completed' ? (
            <Badge variant="success">Completed</Badge>
          ) : revision.status === 'cancelled' ? (
            <Badge variant="danger">Cancelled</Badge>
          ) : isOverdue ? (
            <Badge variant="danger">Overdue</Badge>
          ) : (
            <Badge variant="warning">Pending</Badge>
          )}
        </div>

        <div className="space-y-2 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs dark:border-zinc-800/80 dark:bg-zinc-900/50">
          <div className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300">
            <CalendarClock className="h-4 w-4 text-zinc-400" aria-hidden="true" />
            <span>
              Scheduled: <strong>{formatTaskDueDate(revision.scheduledDate, timeZone)}</strong>
            </span>
          </div>
          <p className="text-zinc-500 dark:text-zinc-400">
            Interval: Day {revision.intervalDays}
            {revision.scheduleFinished ? ' (Final revision)' : ''}
          </p>
          {revision.completedAt ? (
            <p className="text-emerald-700 dark:text-emerald-400">
              Completed: {formatTaskDueDate(revision.completedAt, timeZone)}
            </p>
          ) : null}
        </div>

        {isPending ? (
          <div className="space-y-2 rounded-lg border border-zinc-200/80 p-3 dark:border-zinc-800/80">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Snooze or Reschedule
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSnooze(1)}
                disabled={isBusy}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Snooze +1d</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleSnooze(3)}
                disabled={isBusy}
              >
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Snooze +3d</span>
              </Button>
            </div>
            <div className="flex items-end gap-2 pt-1">
              <div className="flex-1">
                <Input
                  type="date"
                  label="Reschedule date"
                  aria-label="Reschedule revision date"
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleRescheduleDate()}
                disabled={isBusy || !rescheduleDate}
              >
                Move Date
              </Button>
            </div>
          </div>
        ) : null}

        {historyItems.length > 0 ? (
          <div className="space-y-1.5 rounded-lg border border-zinc-200/80 p-3 dark:border-zinc-800/80">
            <p className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Revision History
            </p>
            <ul className="space-y-1 text-xs">
              {historyItems.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between text-zinc-600 dark:text-zinc-400"
                >
                  <span>
                    Rev {item.revisionNumber} (Day {item.intervalDays})
                  </span>
                  <span>
                    {item.status === 'completed' && item.completedAt
                      ? `Completed ${formatTaskDueDate(item.completedAt, timeZone)}`
                      : item.status === 'cancelled'
                        ? 'Cancelled'
                        : `Due ${formatTaskDueDate(item.scheduledDate, timeZone)}`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {mutationError ? (
          <p className="text-xs text-red-600 dark:text-red-400" role="alert">
            {getErrorMessage(mutationError, 'Failed to update revision')}
          </p>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-2">
          {isPending ? (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleCancel()}
                loading={cancelMutation.isPending}
                disabled={isBusy}
              >
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cancel Schedule</span>
              </Button>
              <Button
                size="sm"
                onClick={() => void handleComplete()}
                loading={completeMutation.isPending}
                disabled={isBusy}
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mark Completed</span>
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
