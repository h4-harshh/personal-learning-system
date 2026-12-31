import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  SecondaryButton,
} from '../../src/components/ui';
import { useFoldersList, useFolderTree } from '../../src/features/folders/hooks/useFolders';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import { TaskCard } from '../../src/features/tasks/components/TaskCard';
import { TaskFormModal } from '../../src/features/tasks/components/TaskFormModal';
import { useTasksList, useUpdateTask } from '../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import { getDayBoundaries } from '../../src/utils/date-boundaries';

export default function DashboardScreen() {
  const router = useRouter();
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

  const folderMap = useMemo(
    () => new Map((foldersQuery.data ?? []).map((f) => [f.id, f])),
    [foldersQuery.data],
  );
  const tagMap = useMemo(
    () => new Map((tagsQuery.data ?? []).map((t) => [t.id, t])),
    [tagsQuery.data],
  );

  const refetchAll = useCallback(() => {
    void Promise.all([
      todoCountQuery.refetch(),
      inProgressCountQuery.refetch(),
      completedCountQuery.refetch(),
      todayTasksQuery.refetch(),
      upcomingTasksQuery.refetch(),
      overdueTodoQuery.refetch(),
      overdueInProgressQuery.refetch(),
    ]);
  }, [
    todoCountQuery,
    inProgressCountQuery,
    completedCountQuery,
    todayTasksQuery,
    upcomingTasksQuery,
    overdueTodoQuery,
    overdueInProgressQuery,
  ]);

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
              {boundaries.dateLabel}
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
  shortcutsRow: { flexDirection: 'row', gap: 10 },
  shortcutChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 10,
  },
  shortcutText: { fontSize: 13, fontWeight: '600' },
  section: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  smallBtn: { height: 32, paddingHorizontal: 10 },
  listGap: { gap: 10 },
});
