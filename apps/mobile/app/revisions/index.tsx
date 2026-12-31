import { Ionicons } from '@expo/vector-icons';
import type { Revision, TaskPriority } from '@pls/shared-types';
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
import {
  AppHeader,
  Card,
  ConfirmationDialog,
  DatePickerField,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  PriorityBadge,
  ScreenContainer,
  SearchInput,
  SecondaryButton,
} from '../../src/components/ui';
import {
  cancelRevisionNotification,
  requestRevisionNotificationPermission,
} from '../../src/features/notifications/revision-notifications';
import { useRevisionNotificationSync } from '../../src/features/notifications/useRevisionNotificationSync';
import {
  useCancelRevision,
  useCompleteRevision,
  useRescheduleRevision,
  useRevisionsList,
} from '../../src/features/revisions/hooks/useRevisions';
import {
  filterRevisionsByTab,
  getRevisionTotalSteps,
  type RevisionTab,
} from '../../src/features/revisions/utils/revision-helpers';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import { buildDueDateIsoForDateKey, getCalendarDateKey, resolveSafeTimeZone } from '../../src/utils/calendar-dates';
import { formatDueDate } from '../../src/utils/date-boundaries';

const TABS: Array<{ key: RevisionTab; label: string }> = [
  { key: 'today', label: 'Due Today' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'upcoming', label: 'Upcoming' },
  { key: 'completed', label: 'Completed' },
  { key: 'all', label: 'All' },
];

const PRIORITY_FILTERS: Array<{ value: TaskPriority | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'urgent', label: 'Urgent' },
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

export default function RevisionsScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const timeZone = resolveSafeTimeZone(user?.preferences.timezone);

  const [tab, setTab] = useState<RevisionTab>('today');
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | 'all'>('all');
  const [snoozeTarget, setSnoozeTarget] = useState<Revision | null>(null);
  const [customRescheduleDate, setCustomRescheduleDate] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Revision | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const revisionsQuery = useRevisionsList({
    page: 1,
    limit: 100,
    sortBy: 'scheduledDate',
    sortOrder: 'asc',
  });

  const completeRevision = useCompleteRevision();
  const rescheduleRevision = useRescheduleRevision();
  const cancelRevision = useCancelRevision();

  const allRevisions = useMemo(
    () => revisionsQuery.data?.items ?? [],
    [revisionsQuery.data?.items],
  );

  useRevisionNotificationSync(allRevisions);

  const tabCounts = useMemo(
    () => ({
      today: filterRevisionsByTab(allRevisions, 'today', timeZone).length,
      overdue: filterRevisionsByTab(allRevisions, 'overdue', timeZone).length,
      upcoming: filterRevisionsByTab(allRevisions, 'upcoming', timeZone).length,
      completed: filterRevisionsByTab(allRevisions, 'completed', timeZone).length,
      all: allRevisions.length,
    }),
    [allRevisions, timeZone],
  );

  const visibleRevisions = useMemo(() => {
    const byTab = filterRevisionsByTab(allRevisions, tab, timeZone);
    const trimmed = search.trim().toLowerCase();
    return byTab.filter((rev) => {
      if (priorityFilter !== 'all' && rev.taskPriority !== priorityFilter) {
        return false;
      }
      if (trimmed && !rev.sourceTitle.toLowerCase().includes(trimmed)) {
        return false;
      }
      return true;
    });
  }, [allRevisions, tab, timeZone, search, priorityFilter]);

  async function handleComplete(rev: Revision) {
    setActionFeedback(null);
    if (user?.preferences.notificationsEnabled) {
      await requestRevisionNotificationPermission();
    }
    const result = await completeRevision.mutateAsync(rev.id);
    await cancelRevisionNotification(rev.id);
    if (result.nextRevision) {
      setActionFeedback(
        `Completed! Next revision (#${result.nextRevision.revisionNumber}) scheduled for ${formatDueDate(result.nextRevision.scheduledDate, timeZone)}.`,
      );
    } else {
      setActionFeedback('All revision intervals completed for this item!');
    }
  }

  async function handleSnoozeDays(days: number) {
    if (!snoozeTarget) return;
    setActionFeedback(null);
    await rescheduleRevision.mutateAsync({
      id: snoozeTarget.id,
      input: { snoozeDays: days },
    });
    setSnoozeTarget(null);
    setActionFeedback(`Rescheduled revision by +${days} day${days === 1 ? '' : 's'}.`);
  }

  async function handleCustomReschedule() {
    if (!snoozeTarget || !customRescheduleDate) return;
    setActionFeedback(null);
    const dateKey = getCalendarDateKey(customRescheduleDate, timeZone);
    const iso = buildDueDateIsoForDateKey(dateKey, timeZone, snoozeTarget.scheduledDate);
    await rescheduleRevision.mutateAsync({
      id: snoozeTarget.id,
      input: { scheduledDate: iso },
    });
    setSnoozeTarget(null);
    setCustomRescheduleDate(null);
    setActionFeedback(`Rescheduled revision to ${formatDueDate(iso, timeZone)}.`);
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    await cancelRevision.mutateAsync(cancelTarget.id);
    await cancelRevisionNotification(cancelTarget.id);
    setCancelTarget(null);
  }

  return (
    <ScreenContainer>
      <AppHeader
        title="Revisions"
        onBack={() => router.back()}
        rightAction={
          <Pressable
            onPress={() => router.push('/(tabs)/settings')}
            accessibilityLabel="Revision settings"
            style={styles.headerAction}
          >
            <Ionicons name="settings-outline" size={20} color={palette.text} />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={revisionsQuery.isRefetching}
            onRefresh={() => void revisionsQuery.refetch()}
          />
        }
      >
        <SearchInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search revisions..."
        />

        {/* Status Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {TABS.map((t) => {
            const active = tab === t.key;
            const count = tabCounts[t.key];
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tabChipText,
                    { color: active ? palette.primaryText : palette.text },
                  ]}
                >
                  {t.label} ({count})
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Priority Filter */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {PRIORITY_FILTERS.map((opt) => {
            const active = priorityFilter === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => setPriorityFilter(opt.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? palette.surfaceMuted : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? palette.primary : palette.textMuted,
                    fontSize: 12,
                    fontWeight: '600',
                  }}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {actionFeedback ? (
            <View
              style={[
                styles.feedbackBanner,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.primary },
              ]}
            >
            <Text style={[styles.feedbackText, { color: palette.primary }]}>
              {actionFeedback}
            </Text>
          </View>
        ) : null}

        {revisionsQuery.isLoading ? (
          <LoadingIndicator label="Loading revisions..." />
        ) : revisionsQuery.isError ? (
          <ErrorMessage
            message="Unable to load revisions."
            onRetry={() => void revisionsQuery.refetch()}
          />
        ) : visibleRevisions.length === 0 ? (
          <EmptyState
            icon="repeat-outline"
            title="No revisions here"
            description="Complete a task or schedule a revision from a task or roadmap topic."
          />
        ) : (
          <View style={styles.listGap}>
            {visibleRevisions.map((rev) => {
              const totalSteps = getRevisionTotalSteps(rev);
              const isPending = rev.status === 'pending';
              return (
                <Card key={rev.id}>
                  <View style={styles.cardTop}>
                    <Pressable
                      style={{ flex: 1 }}
                      onPress={() => {
                        if (rev.taskId) {
                          router.push({
                            pathname: '/tasks/[id]',
                            params: { id: rev.taskId },
                          });
                        } else if (rev.roadmapNodeId) {
                          router.push({
                            pathname: '/roadmaps/topic/[nodeId]',
                            params: { nodeId: rev.roadmapNodeId },
                          } as Href);
                        }
                      }}
                    >
                      <Text style={[styles.cardTitle, { color: palette.text }]}>
                        {rev.sourceTitle}
                      </Text>
                    </Pressable>
                    {rev.taskPriority ? (
                      <PriorityBadge priority={rev.taskPriority} />
                    ) : null}
                  </View>

                  <View style={styles.metaRow}>
                    <Text style={[styles.metaBadge, { color: palette.primary }]}>
                      Rev {rev.revisionNumber}/{totalSteps} · Day {rev.intervalDays}
                    </Text>
                    <Text style={[styles.metaDate, { color: palette.textMuted }]}>
                      Due {formatDueDate(rev.scheduledDate, timeZone)}
                    </Text>
                    <Text
                      style={[
                        styles.statusText,
                        {
                          color:
                            rev.status === 'completed'
                              ? '#10b981'
                              : rev.status === 'cancelled'
                                ? palette.textMuted
                                : '#f59e0b',
                        },
                      ]}
                    >
                      {rev.status.toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.actionsRow}>
                    {isPending ? (
                      <>
                        <PrimaryButton
                          label="Complete"
                          loading={
                            completeRevision.isPending &&
                            completeRevision.variables === rev.id
                          }
                          onPress={() => void handleComplete(rev)}
                          style={styles.smallBtn}
                        />
                        <SecondaryButton
                          label="Snooze"
                          onPress={() => {
                            setSnoozeTarget(rev);
                            setCustomRescheduleDate(rev.scheduledDate);
                          }}
                          style={styles.smallBtn}
                        />
                        <SecondaryButton
                          label="Cancel"
                          onPress={() => setCancelTarget(rev)}
                          style={styles.smallBtn}
                        />
                      </>
                    ) : null}
                    {rev.taskId ? (
                      <SecondaryButton
                        label="Open Task"
                        onPress={() =>
                          router.push({
                            pathname: '/tasks/[id]',
                            params: { id: rev.taskId! },
                          })
                        }
                        style={styles.smallBtn}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Snooze / Reschedule Modal */}
      <Modal
        visible={Boolean(snoozeTarget)}
        animationType="slide"
        transparent
        onRequestClose={() => setSnoozeTarget(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: palette.surface }]}>
            <Text style={[styles.modalTitle, { color: palette.text }]}>
              Reschedule Revision
            </Text>
            <Text style={[styles.modalSub, { color: palette.textMuted }]}>
              {snoozeTarget?.sourceTitle}
            </Text>

            <View style={styles.snoozeRow}>
              {[1, 3, 7].map((days) => (
                <SecondaryButton
                  key={days}
                  label={`+${days}d`}
                  onPress={() => void handleSnoozeDays(days)}
                  disabled={rescheduleRevision.isPending}
                  style={{ flex: 1 }}
                />
              ))}
            </View>

            <DatePickerField
              label="Or pick a specific date"
              valueIso={customRescheduleDate}
              onChangeIso={setCustomRescheduleDate}
            />

            <View style={styles.modalActions}>
              <SecondaryButton
                label="Close"
                onPress={() => setSnoozeTarget(null)}
                style={{ flex: 1 }}
              />
              <PrimaryButton
                label="Save Date"
                loading={rescheduleRevision.isPending}
                disabled={!customRescheduleDate || rescheduleRevision.isPending}
                onPress={() => void handleCustomReschedule()}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmationDialog
        visible={Boolean(cancelTarget)}
        title="Cancel Revision Schedule"
        description={`Cancel pending revision for "${cancelTarget?.sourceTitle ?? ''}"?`}
        confirmLabel="Cancel Revision"
        loading={cancelRevision.isPending}
        onCancel={() => setCancelTarget(null)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerAction: { padding: 6 },
  scroll: { gap: 12, paddingBottom: 32 },
  tabsRow: { gap: 8, paddingVertical: 2 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  tabChipText: { fontSize: 13, fontWeight: '600' },
  filterChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  feedbackBanner: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  feedbackText: { fontSize: 13, fontWeight: '500' },
  listGap: { gap: 10 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  metaBadge: { fontSize: 12, fontWeight: '700' },
  metaDate: { fontSize: 12 },
  statusText: { fontSize: 11, fontWeight: '700' },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  smallBtn: { minHeight: 36, paddingHorizontal: 12, paddingVertical: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    gap: 12,
  },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  modalSub: { fontSize: 13 },
  snoozeRow: { flexDirection: 'row', gap: 8 },
  modalActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
