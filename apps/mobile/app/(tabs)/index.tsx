import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Card,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/ui';
import {
  buildDashboardRevisionSummary,
  computeTaskCompletionRate,
} from '../../src/features/dashboard/utils/dashboard-helpers';
import { useFoldersList, useFolderTree } from '../../src/features/folders/hooks/useFolders';
import { noteKeys, useNotesList } from '../../src/features/notes/hooks/useNotes';
import {
  revisionKeys,
  useCompleteRevision,
  useRevisionsList,
} from '../../src/features/revisions/hooks/useRevisions';
import { getRevisionTotalSteps } from '../../src/features/revisions/utils/revision-helpers';
import {
  roadmapKeys,
  useRoadmapsList,
  useRoadmapsNodeTrees,
} from '../../src/features/roadmaps/hooks/useRoadmaps';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import { TaskCard } from '../../src/features/tasks/components/TaskCard';
import { TaskFormModal } from '../../src/features/tasks/components/TaskFormModal';
import { taskKeys, useTasksList, useUpdateTask } from '../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import { formatDueDate, getDayBoundaries } from '../../src/utils/date-boundaries';
import { calculateRoadmapProgress } from '../../src/utils/roadmap-helpers';

export default function DashboardScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const timeZone = user?.preferences.timezone || 'UTC';
  const boundaries = useMemo(() => getDayBoundaries(timeZone), [timeZone]);
  const endOfYesterdayIso = useMemo(
    () => new Date(new Date(boundaries.startOfTodayIso).getTime() - 1).toISOString(),
    [boundaries.startOfTodayIso],
  );

  const [createOpen, setCreateOpen] = useState(false);

  const todoCountQuery = useTasksList({ page: 1, limit: 1, status: 'todo' });
  const inProgressCountQuery = useTasksList({ page: 1, limit: 1, status: 'in_progress' });
  const completedCountQuery = useTasksList({ page: 1, limit: 1, status: 'completed' });
  const todayTasksQuery = useTasksList({
    page: 1,
    limit: 5,
    dueAfter: boundaries.startOfTodayIso,
    dueBefore: boundaries.endOfTodayIso,
    sortBy: 'dueDate',
    sortOrder: 'asc',
  });
  const upcomingTasksQuery = useTasksList({
    page: 1,
    limit: 5,
    dueAfter: boundaries.startOfTomorrowIso,
    dueBefore: boundaries.endOfUpcomingIso,
    sortBy: 'dueDate',
    sortOrder: 'asc',
  });
  const overdueTodoQuery = useTasksList({
    page: 1,
    limit: 1,
    status: 'todo',
    dueBefore: endOfYesterdayIso,
  });
  const overdueInProgressQuery = useTasksList({
    page: 1,
    limit: 1,
    status: 'in_progress',
    dueBefore: endOfYesterdayIso,
  });

  const foldersQuery = useFoldersList();
  const folderTreeQuery = useFolderTree();
  const tagsQuery = useTagsList();
  const updateTask = useUpdateTask();

  const revisionsQuery = useRevisionsList({
    page: 1,
    limit: 100,
    sortBy: 'scheduledDate',
    sortOrder: 'asc',
  });
  const completeRevision = useCompleteRevision();

  const roadmapsQuery = useRoadmapsList();
  const topRoadmaps = useMemo(
    () => (roadmapsQuery.data ?? []).slice(0, 4),
    [roadmapsQuery.data],
  );
  const roadmapTreeQueries = useRoadmapsNodeTrees(topRoadmaps.map((r) => r.id));

  const recentNotesQuery = useNotesList({ page: 1, limit: 5 });

  const folderMap = useMemo(
    () => new Map((foldersQuery.data ?? []).map((f) => [f.id, f])),
    [foldersQuery.data],
  );
  const tagMap = useMemo(
    () => new Map((tagsQuery.data ?? []).map((t) => [t.id, t])),
    [tagsQuery.data],
  );

  const refetchAll = useCallback(() => {
    void queryClient.refetchQueries({ queryKey: taskKeys.all, type: 'active' });
    void queryClient.refetchQueries({ queryKey: revisionKeys.all, type: 'active' });
    void queryClient.refetchQueries({ queryKey: roadmapKeys.all, type: 'active' });
    void queryClient.refetchQueries({ queryKey: noteKeys.all, type: 'active' });
  }, [queryClient]);

  useFocusEffect(
    useCallback(() => {
      refetchAll();
    }, [refetchAll]),
  );

  const isLoading =
    todoCountQuery.isLoading || todayTasksQuery.isLoading || upcomingTasksQuery.isLoading;
  const isRefreshing =
    todoCountQuery.isRefetching || todayTasksQuery.isRefetching || upcomingTasksQuery.isRefetching;
  const hasError = todayTasksQuery.isError || upcomingTasksQuery.isError;

  const activeCount =
    (todoCountQuery.data?.meta.total ?? 0) + (inProgressCountQuery.data?.meta.total ?? 0);
  const dueTodayCount = todayTasksQuery.data?.meta.total ?? 0;
  const completedCount = completedCountQuery.data?.meta.total ?? 0;
  const overdueCount =
    (overdueTodoQuery.data?.meta.total ?? 0) + (overdueInProgressQuery.data?.meta.total ?? 0);
  const completionRate = computeTaskCompletionRate(activeCount, completedCount);

  const revisionSummary = useMemo(
    () => buildDashboardRevisionSummary(revisionsQuery.data?.items ?? [], timeZone),
    [revisionsQuery.data?.items, timeZone],
  );

  const summaryCards = [
    { label: 'Active', value: activeCount, color: palette.primary },
    { label: 'Due Today', value: dueTodayCount, color: '#0ea5e9' },
    { label: 'Completed', value: completedCount, color: '#10b981' },
    { label: 'Overdue', value: overdueCount, color: palette.danger },
  ];

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={refetchAll} />}
      >
        {/* Header */}
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={[styles.greeting, { color: palette.text }]}>
              Hello, {user?.name ?? 'Learner'}
            </Text>
            <Text style={[styles.dateText, { color: palette.textMuted }]}>
              {boundaries.dateLabel} · {completionRate}% completion rate
            </Text>
          </View>
          <PrimaryButton
            label="+ Task"
            onPress={() => setCreateOpen(true)}
            style={styles.addBtn}
          />
        </View>

        {/* Summary Cards */}
        <View style={styles.summaryGrid}>
          {summaryCards.map((item) => (
            <View
              key={item.label}
              style={[
                styles.summaryCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.summaryValue, { color: item.color }]}>{item.value}</Text>
              <Text style={[styles.summaryLabel, { color: palette.textMuted }]}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>

        {/* Completion Rate Bar */}
        <Card>
          <View style={styles.sectionHeader}>
            <Text style={[styles.completionTitle, { color: palette.text }]}>
              Completion Rate
            </Text>
            <Text style={[styles.completionPct, { color: palette.primary }]}>
              {completionRate}%
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: '#10b981', width: `${completionRate}%` },
              ]}
            />
          </View>
          <Text style={[styles.completionSub, { color: palette.textMuted }]}>
            {completedCount} completed out of {activeCount + completedCount} tracked tasks
          </Text>
        </Card>

        {/* Shortcuts */}
        <View style={styles.shortcutsRow}>
          <Pressable
            onPress={() => router.push('/(tabs)/tasks')}
            style={[
              styles.shortcutChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="checkbox-outline" size={16} color={palette.primary} />
            <Text style={[styles.shortcutText, { color: palette.text }]}>All Tasks</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/folders' as Href)}
            style={[
              styles.shortcutChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="folder-outline" size={16} color={palette.primary} />
            <Text style={[styles.shortcutText, { color: palette.text }]}>Folders</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/tags' as Href)}
            style={[
              styles.shortcutChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="pricetag-outline" size={16} color={palette.primary} />
            <Text style={[styles.shortcutText, { color: palette.text }]}>Tags</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/notes' as Href)}
            style={[
              styles.shortcutChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="document-text-outline" size={16} color={palette.primary} />
            <Text style={[styles.shortcutText, { color: palette.text }]}>Notes</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/revisions' as Href)}
            style={[
              styles.shortcutChip,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="repeat-outline" size={16} color={palette.primary} />
            <Text style={[styles.shortcutText, { color: palette.text }]}>Revisions</Text>
          </Pressable>
        </View>

        {isLoading ? (
          <LoadingIndicator label="Loading your tasks..." />
        ) : hasError ? (
          <ErrorMessage message="Unable to load dashboard tasks." onRetry={refetchAll} />
        ) : (
          <>
            {/* Today's Tasks */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Today&apos;s Tasks
                </Text>
                <SecondaryButton
                  label="View All"
                  onPress={() => router.push('/(tabs)/tasks')}
                  style={styles.smallBtn}
                />
              </View>
              {(todayTasksQuery.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon="checkmark-done-outline"
                  title="Nothing due today"
                  description="Tap + Task to schedule a task for today."
                />
              ) : (
                <View style={styles.listGap}>
                  {todayTasksQuery.data?.items.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      timeZone={timeZone}
                      startOfTodayIso={boundaries.startOfTodayIso}
                      folderMap={folderMap}
                      tagMap={tagMap}
                      onPress={() =>
                        router.push({ pathname: '/tasks/[id]', params: { id: task.id } })
                      }
                      onToggleComplete={() =>
                        void updateTask.mutateAsync({
                          id: task.id,
                          input: {
                            status: task.status === 'completed' ? 'todo' : 'completed',
                          },
                        })
                      }
                    />
                  ))}
                </View>
              )}
            </View>

            {/* Upcoming Tasks */}
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                Upcoming (Next 7 Days)
              </Text>
              {(upcomingTasksQuery.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon="calendar-outline"
                  title="No upcoming tasks"
                  description="Tasks due in the next 7 days will appear here."
                />
              ) : (
                <View style={styles.listGap}>
                  {upcomingTasksQuery.data?.items.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      timeZone={timeZone}
                      startOfTodayIso={boundaries.startOfTodayIso}
                      folderMap={folderMap}
                      tagMap={tagMap}
                      onPress={() =>
                        router.push({ pathname: '/tasks/[id]', params: { id: task.id } })
                      }
                      onToggleComplete={() =>
                        void updateTask.mutateAsync({
                          id: task.id,
                          input: {
                            status: task.status === 'completed' ? 'todo' : 'completed',
                          },
                        })
                      }
                    />
                  ))}
                </View>
              )}
            </View>

            {/* Revision Reminders */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Revision Reminders
                </Text>
                <SecondaryButton
                  label="View All"
                  onPress={() => router.push('/revisions' as Href)}
                  style={styles.smallBtn}
                />
              </View>
              <View style={styles.revCountRow}>
                {[
                  { label: 'Today', value: revisionSummary.dueTodayCount, color: palette.primary },
                  { label: 'Overdue', value: revisionSummary.overdueCount, color: palette.danger },
                  { label: 'Upcoming', value: revisionSummary.upcomingCount, color: '#0ea5e9' },
                  { label: 'Done', value: revisionSummary.completedCount, color: '#10b981' },
                ].map((stat) => (
                  <View
                    key={stat.label}
                    style={[
                      styles.revStatChip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.revStatVal, { color: stat.color }]}>{stat.value}</Text>
                    <Text style={[styles.revStatLabel, { color: palette.textMuted }]}>
                      {stat.label}
                    </Text>
                  </View>
                ))}
              </View>
              {revisionsQuery.isLoading ? (
                <LoadingIndicator label="Loading revisions..." />
              ) : revisionsQuery.isError ? (
                <ErrorMessage
                  message="Unable to load revision reminders."
                  onRetry={() => void revisionsQuery.refetch()}
                />
              ) : revisionSummary.actionableRevisions.length === 0 ? (
                <EmptyState
                  icon="repeat-outline"
                  title="No revisions due today"
                  description="Completed tasks automatically schedule spaced-repetition revisions."
                />
              ) : (
                <View style={styles.listGap}>
                  {revisionSummary.actionableRevisions.map((rev) => (
                    <Card key={rev.id}>
                      <View style={styles.revItemRow}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={[styles.revItemTitle, { color: palette.text }]}
                            numberOfLines={1}
                          >
                            {rev.sourceTitle}
                          </Text>
                          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                            Rev {rev.revisionNumber}/{getRevisionTotalSteps(rev)} ·{' '}
                            {rev.isOverdue ? 'Overdue · ' : ''}
                            {formatDueDate(rev.scheduledDate, timeZone)}
                          </Text>
                        </View>
                        <PrimaryButton
                          label="Complete"
                          loading={
                            completeRevision.isPending && completeRevision.variables === rev.id
                          }
                          onPress={() => void completeRevision.mutateAsync(rev.id)}
                          style={styles.smallActionBtn}
                        />
                      </View>
                    </Card>
                  ))}
                </View>
              )}
            </View>

            {/* Learning Progress */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Learning Progress
                </Text>
                <SecondaryButton
                  label="Roadmaps"
                  onPress={() => router.push('/(tabs)/roadmaps')}
                  style={styles.smallBtn}
                />
              </View>
              {roadmapsQuery.isLoading ? (
                <LoadingIndicator label="Loading roadmaps..." />
              ) : roadmapsQuery.isError ? (
                <ErrorMessage
                  message="Unable to load learning roadmaps."
                  onRetry={() => void roadmapsQuery.refetch()}
                />
              ) : topRoadmaps.length === 0 ? (
                <EmptyState
                  icon="map-outline"
                  title="No roadmaps yet"
                  description="Create a learning roadmap to track topic completion."
                />
              ) : (
                <View style={styles.listGap}>
                  {topRoadmaps.map((roadmap, idx) => {
                    const tree = roadmapTreeQueries[idx]?.data;
                    const stats = tree ? calculateRoadmapProgress(tree) : null;
                    return (
                      <Pressable
                        key={roadmap.id}
                        onPress={() =>
                          router.push({
                            pathname: '/roadmaps/[id]',
                            params: { id: roadmap.id },
                          })
                        }
                        style={[
                          styles.itemCard,
                          { backgroundColor: palette.surface, borderColor: palette.border },
                        ]}
                      >
                        <View style={styles.sectionHeader}>
                          <Text
                            style={[styles.revItemTitle, { color: palette.text, flex: 1 }]}
                            numberOfLines={1}
                          >
                            {roadmap.title}
                          </Text>
                          {stats ? (
                            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                              {stats.completed}/{stats.total} ({stats.percentage}%)
                            </Text>
                          ) : null}
                        </View>
                        {stats ? (
                          <View
                            style={[
                              styles.progressTrack,
                              { backgroundColor: palette.surfaceMuted },
                            ]}
                          >
                            <View
                              style={[
                                styles.progressFill,
                                {
                                  backgroundColor: palette.primary,
                                  width: `${stats.percentage}%`,
                                },
                              ]}
                            />
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Recent Notes */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Recent Notes
                </Text>
                <SecondaryButton
                  label="View All"
                  onPress={() => router.push('/notes' as Href)}
                  style={styles.smallBtn}
                />
              </View>
              {recentNotesQuery.isLoading ? (
                <LoadingIndicator label="Loading recent notes..." />
              ) : recentNotesQuery.isError ? (
                <ErrorMessage
                  message="Unable to load recent notes."
                  onRetry={() => void recentNotesQuery.refetch()}
                />
              ) : (recentNotesQuery.data?.items.length ?? 0) === 0 ? (
                <EmptyState
                  icon="document-text-outline"
                  title="No notes yet"
                  description="Markdown notes linked to tasks or topics will appear here."
                />
              ) : (
                <View style={styles.listGap}>
                  {recentNotesQuery.data?.items.map((note) => (
                    <Pressable
                      key={note.id}
                      onPress={() =>
                        router.push({
                          pathname: '/notes/[id]',
                          params: { id: note.id },
                        })
                      }
                      style={[
                        styles.itemCard,
                        { backgroundColor: palette.surface, borderColor: palette.border },
                      ]}
                    >
                      <View style={styles.sectionHeader}>
                        <Text
                          style={[styles.revItemTitle, { color: palette.text, flex: 1 }]}
                          numberOfLines={1}
                        >
                          {note.title}
                        </Text>
                        <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                          {formatDueDate(note.updatedAt, timeZone)}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              )}
            </View>
          </>
        )}
      </ScrollView>

      <TaskFormModal
        visible={createOpen}
        task={null}
        folderTree={folderTreeQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        onClose={() => setCreateOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { padding: 16, gap: 18, paddingBottom: 28 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerText: { flex: 1, gap: 2 },
  greeting: { fontSize: 22, fontWeight: '700' },
  dateText: { fontSize: 13 },
  addBtn: { height: 40, paddingHorizontal: 14 },
  summaryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  summaryCard: {
    width: '48%',
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  summaryValue: { fontSize: 22, fontWeight: '700' },
  summaryLabel: { fontSize: 12, fontWeight: '500' },
  shortcutsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  shortcutChip: {
    minWidth: '30%',
    flexGrow: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  shortcutText: { fontSize: 13, fontWeight: '600' },
  completionTitle: { fontSize: 14, fontWeight: '600' },
  completionPct: { fontSize: 16, fontWeight: '700' },
  completionSub: { fontSize: 12 },
  progressTrack: { height: 7, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  revCountRow: { flexDirection: 'row', gap: 8 },
  revStatChip: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 2,
  },
  revStatVal: { fontSize: 16, fontWeight: '700' },
  revStatLabel: { fontSize: 11, fontWeight: '500' },
  revItemRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  revItemTitle: { fontSize: 14, fontWeight: '600' },
  smallActionBtn: { minHeight: 34, paddingHorizontal: 10, paddingVertical: 6 },
  itemCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  smallBtn: { height: 32, paddingHorizontal: 10 },
  listGap: { gap: 10 },
});
