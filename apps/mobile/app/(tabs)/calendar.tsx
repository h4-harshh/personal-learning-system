import { Ionicons } from '@expo/vector-icons';
import { ApiClientError } from '@pls/api-client';
import type { Revision, Task, TaskPriority, TaskStatus } from '@pls/shared-types';
import { type Href, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Card,
  DatePickerField,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  PriorityBadge,
  SecondaryButton,
} from '../../src/components/ui';
import {
  useCalendarRevisions,
  useCalendarTasks,
  type CalendarFilterState,
  type CalendarItemTypeFilter,
  type MobileCalendarView,
} from '../../src/features/calendar/hooks/useCalendarTasks';
import { useFoldersList, useFolderTree } from '../../src/features/folders/hooks/useFolders';
import {
  cancelRevisionNotification,
  syncRevisionNotifications,
} from '../../src/features/notifications/revision-notifications';
import { useSyncStore } from '../../src/features/offline/store/sync-store';
import {
  useCompleteRevision,
  useRescheduleRevision,
} from '../../src/features/revisions/hooks/useRevisions';
import { getRevisionTotalSteps } from '../../src/features/revisions/utils/revision-helpers';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import { TaskCard } from '../../src/features/tasks/components/TaskCard';
import { TaskFormModal } from '../../src/features/tasks/components/TaskFormModal';
import { useUpdateTask } from '../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import {
  buildDueDateIsoForDateKey,
  buildMonthGrid,
  buildWeekDays,
  formatCalendarHeaderTitle,
  formatDateKey,
  getCalendarDateKey,
  groupRevisionsByDateKey,
  groupTasksByDateKey,
  parseDateKey,
  resolveSafeTimeZone,
  shiftDateKey,
  shiftMonth,
  WEEKDAY_SHORT_LABELS,
} from '../../src/utils/calendar-dates';
import { formatDueDate, getDayBoundaries } from '../../src/utils/date-boundaries';

const STATUS_OPTIONS: Array<{ value: TaskStatus | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const PRIORITY_OPTIONS: Array<{ value: TaskPriority | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export default function CalendarTabScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const timeZone = resolveSafeTimeZone(user?.preferences.timezone);
  const boundaries = useMemo(() => getDayBoundaries(timeZone), [timeZone]);
  const todayKey = useMemo(() => getCalendarDateKey(new Date(), timeZone), [timeZone]);

  const [view, setView] = useState<MobileCalendarView>('month');
  const [itemTypeFilter, setItemTypeFilter] = useState<CalendarItemTypeFilter>('all');
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);
  const [filters, setFilters] = useState<CalendarFilterState>({});
  const [filterModalOpen, setFilterModalOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const [rescheduleTarget, setRescheduleTarget] = useState<Revision | null>(null);
  const [customRevisionDateIso, setCustomRevisionDateIso] = useState<string | null>(null);
  const [revisionFeedback, setRevisionFeedback] = useState<string | null>(null);
  const [revisionActionError, setRevisionActionError] = useState<string | null>(null);

  const isOnline = useSyncStore((s) => s.isOnline);
  const tasksQuery = useCalendarTasks(view, selectedDateKey, timeZone, filters);
  const revisionsQuery = useCalendarRevisions(view, selectedDateKey, timeZone);
  const foldersQuery = useFoldersList();
  const folderTreeQuery = useFolderTree();
  const tagsQuery = useTagsList();
  const updateTask = useUpdateTask();
  const completeRevision = useCompleteRevision();
  const rescheduleRevision = useRescheduleRevision();

  const folderMap = useMemo(
    () => new Map((foldersQuery.data ?? []).map((f) => [f.id, f])),
    [foldersQuery.data],
  );
  const tagMap = useMemo(
    () => new Map((tagsQuery.data ?? []).map((t) => [t.id, t])),
    [tagsQuery.data],
  );

  const tasks = useMemo(() => tasksQuery.data?.items ?? [], [tasksQuery.data?.items]);
  const revisions = useMemo(
    () => revisionsQuery.data?.items ?? [],
    [revisionsQuery.data?.items],
  );
  const groupedTasks = useMemo(
    () =>
      itemTypeFilter === 'revisions'
        ? new Map<string, Task[]>()
        : groupTasksByDateKey(tasks, timeZone),
    [tasks, timeZone, itemTypeFilter],
  );
  const groupedRevisions = useMemo(
    () =>
      itemTypeFilter === 'tasks'
        ? new Map<string, Revision[]>()
        : groupRevisionsByDateKey(revisions, timeZone),
    [revisions, timeZone, itemTypeFilter],
  );

  const monthCells = useMemo(() => buildMonthGrid(selectedDateKey), [selectedDateKey]);
  const weekDays = useMemo(() => buildWeekDays(selectedDateKey), [selectedDateKey]);
  const selectedTasks = useMemo(
    () => groupedTasks.get(selectedDateKey) ?? [],
    [groupedTasks, selectedDateKey],
  );
  const selectedRevisions = useMemo(
    () => groupedRevisions.get(selectedDateKey) ?? [],
    [groupedRevisions, selectedDateKey],
  );

  const headerTitle = useMemo(
    () => formatCalendarHeaderTitle(view, selectedDateKey),
    [view, selectedDateKey],
  );

  const activeFilterCount =
    (filters.status ? 1 : 0) +
    (filters.priority ? 1 : 0) +
    (filters.folderId ? 1 : 0) +
    (filters.tagId ? 1 : 0);

  function handlePrev() {
    if (view === 'month') {
      const { year, month } = parseDateKey(selectedDateKey);
      const prev = shiftMonth(year, month, -1);
      setSelectedDateKey(formatDateKey(prev.year, prev.month, 1));
    } else if (view === 'week') {
      setSelectedDateKey(shiftDateKey(selectedDateKey, -7));
    } else {
      setSelectedDateKey(shiftDateKey(selectedDateKey, -1));
    }
  }

  function handleNext() {
    if (view === 'month') {
      const { year, month } = parseDateKey(selectedDateKey);
      const next = shiftMonth(year, month, 1);
      setSelectedDateKey(formatDateKey(next.year, next.month, 1));
    } else if (view === 'week') {
      setSelectedDateKey(shiftDateKey(selectedDateKey, 7));
    } else {
      setSelectedDateKey(shiftDateKey(selectedDateKey, 1));
    }
  }

  function handleToday() {
    setSelectedDateKey(todayKey);
  }

  const defaultDueDateIso = useMemo(
    () => buildDueDateIsoForDateKey(selectedDateKey, timeZone),
    [selectedDateKey, timeZone],
  );

  async function syncNotificationsAfterRevisionMutation(updatedOrNext?: Revision | null) {
    const notificationsEnabled = user?.preferences.notificationsEnabled ?? false;
    const nextList = updatedOrNext
      ? [...revisions.filter((r) => r.id !== updatedOrNext.id), updatedOrNext]
      : revisions;
    await syncRevisionNotifications({
      revisions: nextList,
      notificationsEnabled,
      timeZone,
    });
  }

  async function handleCompleteRevision(rev: Revision) {
    setRevisionFeedback(null);
    setRevisionActionError(null);
    if (!isOnline) {
      setRevisionActionError('Completing a revision requires an internet connection.');
      return;
    }
    try {
      const result = await completeRevision.mutateAsync(rev.id);
      await cancelRevisionNotification(rev.id);
      await syncNotificationsAfterRevisionMutation(result.nextRevision);
      setRevisionFeedback(
        result.nextRevision
          ? `Completed! Next revision (#${result.nextRevision.revisionNumber}) scheduled for ${formatDueDate(result.nextRevision.scheduledDate, timeZone)}.`
          : 'All revision intervals completed for this item!',
      );
    } catch (err) {
      setRevisionActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Failed to complete revision.',
      );
    }
  }

  async function handleSnoozeRevisionDays(days: number) {
    if (!rescheduleTarget) return;
    setRevisionFeedback(null);
    setRevisionActionError(null);
    if (!isOnline) {
      setRevisionActionError('Rescheduling a revision requires an internet connection.');
      return;
    }
    try {
      const updated = await rescheduleRevision.mutateAsync({
        id: rescheduleTarget.id,
        input: { snoozeDays: days },
      });
      await syncNotificationsAfterRevisionMutation(updated);
      setRescheduleTarget(null);
      setRevisionFeedback(
        `Revision rescheduled to ${formatDueDate(updated.scheduledDate, timeZone)}.`,
      );
    } catch (err) {
      setRevisionActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Failed to reschedule revision.',
      );
    }
  }

  async function handleSaveCustomRevisionDate() {
    if (!rescheduleTarget || !customRevisionDateIso) return;
    setRevisionFeedback(null);
    setRevisionActionError(null);
    if (!isOnline) {
      setRevisionActionError('Rescheduling a revision requires an internet connection.');
      return;
    }
    try {
      const dateKey = getCalendarDateKey(customRevisionDateIso, timeZone);
      const iso = buildDueDateIsoForDateKey(dateKey, timeZone, rescheduleTarget.scheduledDate);
      const updated = await rescheduleRevision.mutateAsync({
        id: rescheduleTarget.id,
        input: { scheduledDate: iso },
      });
      await syncNotificationsAfterRevisionMutation(updated);
      setRescheduleTarget(null);
      setCustomRevisionDateIso(null);
      setRevisionFeedback(`Revision rescheduled to ${formatDueDate(iso, timeZone)}.`);
    } catch (err) {
      setRevisionActionError(
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : 'Failed to reschedule revision.',
      );
    }
  }

  function handleRefreshCalendar() {
    void Promise.all([tasksQuery.refetch(), revisionsQuery.refetch()]);
  }

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={tasksQuery.isRefetching || revisionsQuery.isRefetching}
            onRefresh={handleRefreshCalendar}
          />
        }
      >
        {/* View Switcher & Actions */}
        <View style={styles.topRow}>
          <View
            style={[
              styles.segmented,
              { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
            ]}
          >
            {(['month', 'week', 'day'] as const).map((mode) => {
              const active = view === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => setView(mode)}
                  style={[
                    styles.segmentBtn,
                    active && { backgroundColor: palette.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      { color: active ? palette.primaryText : palette.text },
                    ]}
                  >
                    {mode === 'month' ? 'Month' : mode === 'week' ? 'Week' : 'Day'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={() => setFilterModalOpen(true)}
            style={[
              styles.iconBtn,
              {
                backgroundColor:
                  activeFilterCount > 0 ? palette.surfaceMuted : palette.surface,
                borderColor: activeFilterCount > 0 ? palette.primary : palette.border,
              },
            ]}
          >
            <Ionicons
              name="filter-outline"
              size={18}
              color={activeFilterCount > 0 ? palette.primary : palette.text}
            />
            {activeFilterCount > 0 ? (
              <Text style={[styles.filterBadge, { color: palette.primary }]}>
                {activeFilterCount}
              </Text>
            ) : null}
          </Pressable>
        </View>

        {/* Item Type Filter: All / Tasks / Revisions */}
        <View
          style={[
            styles.segmented,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'tasks', label: 'Tasks' },
              { id: 'revisions', label: 'Revisions' },
            ] as const
          ).map((opt) => {
            const active = itemTypeFilter === opt.id;
            return (
              <Pressable
                key={opt.id}
                onPress={() => setItemTypeFilter(opt.id)}
                style={[styles.segmentBtn, active && { backgroundColor: palette.primary }]}
              >
                <Text
                  style={[
                    styles.segmentText,
                    { color: active ? palette.primaryText : palette.text },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Navigation Header */}
        <View
          style={[
            styles.navCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Pressable onPress={handlePrev} style={styles.navIconBtn} accessibilityLabel="Previous">
            <Ionicons name="chevron-back" size={20} color={palette.text} />
          </Pressable>
          <View style={styles.navTitleWrap}>
            <Text style={[styles.navTitle, { color: palette.text }]}>{headerTitle}</Text>
            <Text style={[styles.tzLabel, { color: palette.textMuted }]}>{timeZone}</Text>
          </View>
          <Pressable onPress={handleToday} style={styles.todayBtn}>
            <Text style={[styles.todayBtnText, { color: palette.primary }]}>Today</Text>
          </Pressable>
          <Pressable onPress={handleNext} style={styles.navIconBtn} accessibilityLabel="Next">
            <Ionicons name="chevron-forward" size={20} color={palette.text} />
          </Pressable>
        </View>

        {/* Month Grid */}
        {view === 'month' ? (
          <View
            style={[
              styles.calendarCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.weekdayRow}>
              {WEEKDAY_SHORT_LABELS.map((day) => (
                <Text key={day} style={[styles.weekdayText, { color: palette.textMuted }]}>
                  {day}
                </Text>
              ))}
            </View>
            <View style={styles.monthGrid}>
              {monthCells.map((cell) => {
                const cellTasks = groupedTasks.get(cell.dateKey) ?? [];
                const cellRevs = groupedRevisions.get(cell.dateKey) ?? [];
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;
                const hasOverdue = cellTasks.some(
                  (t) =>
                    t.dueDate &&
                    t.dueDate < boundaries.startOfTodayIso &&
                    t.status !== 'completed' &&
                    t.status !== 'cancelled',
                );
                return (
                  <Pressable
                    key={cell.dateKey}
                    onPress={() => setSelectedDateKey(cell.dateKey)}
                    style={[
                      styles.monthCell,
                      isSelected && {
                        backgroundColor: palette.surfaceMuted,
                        borderColor: palette.primary,
                      },
                      !isSelected && isToday && { borderColor: palette.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.monthCellNumber,
                        {
                          color: isSelected
                            ? palette.primary
                            : cell.inCurrentMonth
                              ? palette.text
                              : palette.textMuted,
                          fontWeight: isToday || isSelected ? '700' : '500',
                        },
                      ]}
                    >
                      {cell.dayNumber}
                    </Text>
                    {cellTasks.length > 0 || cellRevs.length > 0 ? (
                      <View style={styles.dotRow}>
                        {cellTasks.length > 0 ? (
                          <View
                            style={[
                              styles.dot,
                              {
                                backgroundColor: hasOverdue
                                  ? palette.danger
                                  : palette.primary,
                              },
                            ]}
                          />
                        ) : null}
                        {cellRevs.length > 0 ? (
                          <View style={[styles.dot, { backgroundColor: '#8b5cf6' }]} />
                        ) : null}
                        {cellTasks.length + cellRevs.length > 1 ? (
                          <Text style={[styles.dotCount, { color: palette.textMuted }]}>
                            {cellTasks.length + cellRevs.length}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Week Strip */}
        {view === 'week' ? (
          <View
            style={[
              styles.calendarCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.weekRow}>
              {weekDays.map((cell, index) => {
                const cellTasks = groupedTasks.get(cell.dateKey) ?? [];
                const cellRevs = groupedRevisions.get(cell.dateKey) ?? [];
                const isSelected = cell.dateKey === selectedDateKey;
                const isToday = cell.dateKey === todayKey;
                const countParts: string[] = [];
                if (cellTasks.length > 0) countParts.push(`${cellTasks.length}t`);
                if (cellRevs.length > 0) countParts.push(`${cellRevs.length}r`);
                return (
                  <Pressable
                    key={cell.dateKey}
                    onPress={() => setSelectedDateKey(cell.dateKey)}
                    style={[
                      styles.weekCell,
                      { borderColor: isSelected ? palette.primary : palette.border },
                      isSelected && { backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Text style={[styles.weekDayName, { color: palette.textMuted }]}>
                      {WEEKDAY_SHORT_LABELS[index]}
                    </Text>
                    <Text
                      style={[
                        styles.weekDayNum,
                        {
                          color: isSelected || isToday ? palette.primary : palette.text,
                        },
                      ]}
                    >
                      {cell.dayNumber}
                    </Text>
                    <Text style={[styles.weekCount, { color: palette.textMuted }]}>
                      {countParts.length > 0 ? countParts.join(' ') : '—'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Selected Date Agenda */}
        <View style={styles.agendaHeader}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.agendaTitle, { color: palette.text }]}>
              {formatCalendarHeaderTitle('day', selectedDateKey)}
            </Text>
            <Text style={[styles.agendaSub, { color: palette.textMuted }]}>
              {selectedTasks.length} {selectedTasks.length === 1 ? 'task' : 'tasks'} ·{' '}
              {selectedRevisions.length}{' '}
              {selectedRevisions.length === 1 ? 'revision' : 'revisions'}
            </Text>
          </View>
          <PrimaryButton
            label="+ Task"
            onPress={() => {
              setEditingTask(null);
              setFormOpen(true);
            }}
            style={styles.addBtn}
          />
        </View>

        {revisionFeedback ? (
          <View
            style={[
              styles.feedbackBanner,
              { backgroundColor: palette.surfaceMuted, borderColor: palette.primary },
            ]}
          >
            <Text style={{ color: palette.primary, fontSize: 13, fontWeight: '500' }}>
              {revisionFeedback}
            </Text>
          </View>
        ) : null}

        {revisionActionError ? <ErrorMessage message={revisionActionError} /> : null}

        {(itemTypeFilter !== 'revisions' && tasksQuery.isLoading) ||
        (itemTypeFilter !== 'tasks' && revisionsQuery.isLoading) ? (
          <LoadingIndicator label="Loading scheduled items..." />
        ) : (itemTypeFilter !== 'revisions' && tasksQuery.isError) ||
          (itemTypeFilter !== 'tasks' && revisionsQuery.isError) ? (
          <ErrorMessage
            message="Unable to load calendar items."
            onRetry={handleRefreshCalendar}
          />
        ) : selectedTasks.length === 0 && selectedRevisions.length === 0 ? (
          <EmptyState
            icon="calendar-clear-outline"
            title="Nothing scheduled on this date"
            description="Tap + Task to schedule a task or adjust your calendar filter."
          />
        ) : (
          <View style={styles.listGap}>
            {selectedRevisions.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={[styles.groupHeading, { color: '#8b5cf6' }]}>
                  Scheduled Revisions ({selectedRevisions.length})
                </Text>
                {selectedRevisions.map((rev) => {
                  const totalSteps = getRevisionTotalSteps(rev);
                  return (
                    <Card key={rev.id}>
                      <View style={styles.revCardTop}>
                        <View style={styles.revBadge}>
                          <Ionicons name="repeat-outline" size={12} color="#ffffff" />
                          <Text style={styles.revBadgeText}>REVISION</Text>
                        </View>
                        {rev.taskPriority ? <PriorityBadge priority={rev.taskPriority} /> : null}
                      </View>
                      <Pressable
                        onPress={() => {
                          if (rev.taskId) {
                            router.push({ pathname: '/tasks/[id]', params: { id: rev.taskId } });
                          } else if (rev.roadmapNodeId) {
                            router.push({
                              pathname: '/roadmaps/topic/[nodeId]',
                              params: { nodeId: rev.roadmapNodeId },
                            } as Href);
                          }
                        }}
                      >
                        <Text style={[styles.revTitle, { color: palette.text }]}>
                          {rev.sourceTitle}
                        </Text>
                      </Pressable>
                      <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                        Rev {rev.revisionNumber}/{totalSteps} · Day {rev.intervalDays} ·{' '}
                        {formatDueDate(rev.scheduledDate, timeZone)}
                      </Text>
                      <View style={styles.revActionsRow}>
                        <PrimaryButton
                          label="Complete"
                          loading={
                            completeRevision.isPending && completeRevision.variables === rev.id
                          }
                          onPress={() => void handleCompleteRevision(rev)}
                          style={styles.smallRevBtn}
                        />
                        <SecondaryButton
                          label="Reschedule"
                          onPress={() => {
                            setRevisionActionError(null);
                            setRescheduleTarget(rev);
                            setCustomRevisionDateIso(rev.scheduledDate);
                          }}
                          style={styles.smallRevBtn}
                        />
                      </View>
                    </Card>
                  );
                })}
              </View>
            ) : null}

            {selectedTasks.length > 0 ? (
              <View style={styles.listGap}>
                <Text style={[styles.groupHeading, { color: palette.primary }]}>
                  Scheduled Tasks ({selectedTasks.length})
                </Text>
                {selectedTasks.map((task) => (
                  <View key={task.id} style={styles.taskRowWrap}>
                    <TaskCard
                      task={task}
                      timeZone={timeZone}
                      startOfTodayIso={boundaries.startOfTodayIso}
                      folderMap={folderMap}
                      tagMap={tagMap}
                      onPress={() =>
                        router.push({ pathname: '/tasks/[id]', params: { id: task.id } })
                      }
                      onToggleComplete={() =>
                        updateTask.mutate({
                          id: task.id,
                          input: {
                            status: task.status === 'completed' ? 'todo' : 'completed',
                          },
                        })
                      }
                    />
                    <Pressable
                      onPress={() => {
                        setEditingTask(task);
                        setFormOpen(true);
                      }}
                      style={[
                        styles.reschedulePill,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <Ionicons name="calendar-outline" size={14} color={palette.primary} />
                      <Text style={[styles.rescheduleText, { color: palette.primary }]}>
                        Reschedule / Edit
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        )}
      </ScrollView>

      {/* Revision Reschedule Modal */}
      <Modal
        visible={Boolean(rescheduleTarget)}
        animationType="slide"
        transparent
        onRequestClose={() => setRescheduleTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Reschedule Revision
              </Text>
              <Pressable onPress={() => setRescheduleTarget(null)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>
              {rescheduleTarget?.sourceTitle}
            </Text>
            {revisionActionError ? <ErrorMessage message={revisionActionError} /> : null}
            <View style={styles.snoozeRow}>
              {[1, 3, 7].map((days) => (
                <SecondaryButton
                  key={days}
                  label={`+${days}d`}
                  disabled={rescheduleRevision.isPending}
                  onPress={() => void handleSnoozeRevisionDays(days)}
                  style={{ flex: 1 }}
                />
              ))}
            </View>
            <DatePickerField
              label="Or pick a specific date"
              valueIso={customRevisionDateIso}
              onChangeIso={setCustomRevisionDateIso}
            />
            <View style={styles.modalActions}>
              <SecondaryButton
                label="Cancel"
                onPress={() => setRescheduleTarget(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Save Date"
                loading={rescheduleRevision.isPending}
                disabled={!customRevisionDateIso || rescheduleRevision.isPending}
                onPress={() => void handleSaveCustomRevisionDate()}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Task Create / Reschedule Modal */}
      <TaskFormModal
        visible={formOpen}
        task={editingTask}
        folderTree={folderTreeQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        defaultDueDate={editingTask ? undefined : defaultDueDateIso}
        onClose={() => {
          setFormOpen(false);
          setEditingTask(null);
        }}
      />

      {/* Filter Modal */}
      <Modal
        visible={filterModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setFilterModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Filter Calendar
              </Text>
              <Pressable onPress={() => setFilterModalOpen(false)}>
                <Ionicons name="close" size={22} color={palette.textMuted} />
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.modalBody}>
              <Text style={[styles.filterLabel, { color: palette.textMuted }]}>Status</Text>
              <View style={styles.chipWrap}>
                {STATUS_OPTIONS.map((opt) => {
                  const active = filters.status === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setFilters((f) => ({ ...f, status: opt.value }))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 13,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[styles.filterLabel, { color: palette.textMuted }]}>Priority</Text>
              <View style={styles.chipWrap}>
                {PRIORITY_OPTIONS.map((opt) => {
                  const active = filters.priority === opt.value;
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => setFilters((f) => ({ ...f, priority: opt.value }))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 13,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {(foldersQuery.data?.length ?? 0) > 0 ? (
                <>
                  <Text style={[styles.filterLabel, { color: palette.textMuted }]}>
                    Folder
                  </Text>
                  <View style={styles.chipWrap}>
                    <Pressable
                      onPress={() => setFilters((f) => ({ ...f, folderId: undefined }))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: !filters.folderId
                            ? palette.primary
                            : palette.surfaceMuted,
                          borderColor: !filters.folderId
                            ? palette.primary
                            : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: !filters.folderId ? palette.primaryText : palette.text,
                          fontSize: 13,
                        }}
                      >
                        All
                      </Text>
                    </Pressable>
                    {foldersQuery.data?.map((folder) => {
                      const active = filters.folderId === folder.id;
                      return (
                        <Pressable
                          key={folder.id}
                          onPress={() =>
                            setFilters((f) => ({ ...f, folderId: folder.id }))
                          }
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active
                                ? palette.primary
                                : palette.surfaceMuted,
                              borderColor: active ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? palette.primaryText : palette.text,
                              fontSize: 13,
                            }}
                          >
                            {folder.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}

              {(tagsQuery.data?.length ?? 0) > 0 ? (
                <>
                  <Text style={[styles.filterLabel, { color: palette.textMuted }]}>Tag</Text>
                  <View style={styles.chipWrap}>
                    <Pressable
                      onPress={() => setFilters((f) => ({ ...f, tagId: undefined }))}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: !filters.tagId
                            ? palette.primary
                            : palette.surfaceMuted,
                          borderColor: !filters.tagId ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: !filters.tagId ? palette.primaryText : palette.text,
                          fontSize: 13,
                        }}
                      >
                        All
                      </Text>
                    </Pressable>
                    {tagsQuery.data?.map((tag) => {
                      const active = filters.tagId === tag.id;
                      return (
                        <Pressable
                          key={tag.id}
                          onPress={() => setFilters((f) => ({ ...f, tagId: tag.id }))}
                          style={[
                            styles.chip,
                            {
                              backgroundColor: active
                                ? palette.primary
                                : palette.surfaceMuted,
                              borderColor: active ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <Text
                            style={{
                              color: active ? palette.primaryText : palette.text,
                              fontSize: 13,
                            }}
                          >
                            #{tag.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </>
              ) : null}
            </ScrollView>

            <View style={styles.modalActions}>
              <SecondaryButton
                label="Clear"
                onPress={() => setFilters({})}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Apply"
                onPress={() => setFilterModalOpen(false)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 14, paddingBottom: 32 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  segmented: {
    flex: 1,
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 7,
    alignItems: 'center',
  },
  segmentText: { fontSize: 13, fontWeight: '600' },
  iconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  filterBadge: { fontSize: 12, fontWeight: '700' },
  navCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 10,
    gap: 8,
  },
  navIconBtn: { padding: 6 },
  navTitleWrap: { flex: 1 },
  navTitle: { fontSize: 16, fontWeight: '700' },
  tzLabel: { fontSize: 11, marginTop: 1 },
  todayBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  todayBtnText: { fontSize: 13, fontWeight: '600' },
  calendarCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 10,
    gap: 8,
  },
  weekdayRow: { flexDirection: 'row' },
  weekdayText: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  monthGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  monthCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 2,
  },
  monthCellNumber: { fontSize: 13 },
  dotRow: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  dotCount: { fontSize: 10, fontWeight: '600' },
  weekRow: { flexDirection: 'row', gap: 4 },
  weekCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  weekDayName: { fontSize: 11, fontWeight: '600' },
  weekDayNum: { fontSize: 15, fontWeight: '700' },
  weekCount: { fontSize: 11 },
  agendaHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  agendaTitle: { fontSize: 16, fontWeight: '700' },
  agendaSub: { fontSize: 12, marginTop: 2 },
  addBtn: { paddingHorizontal: 14, minHeight: 38 },
  listGap: { gap: 10 },
  taskRowWrap: { gap: 6 },
  reschedulePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
  },
  rescheduleText: { fontSize: 12, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '80%',
    gap: 12,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  modalBody: { gap: 12, paddingBottom: 8 },
  filterLabel: { fontSize: 12, fontWeight: '600' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  modalActions: { flexDirection: 'row', gap: 10, paddingTop: 4 },
  feedbackBanner: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  groupHeading: { fontSize: 13, fontWeight: '700', marginTop: 4 },
  revCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  revBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#8b5cf6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  revBadgeText: { color: '#ffffff', fontSize: 10, fontWeight: '700' },
  revTitle: { fontSize: 15, fontWeight: '700' },
  revActionsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  smallRevBtn: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 6 },
  snoozeRow: { flexDirection: 'row', gap: 8 },
});
