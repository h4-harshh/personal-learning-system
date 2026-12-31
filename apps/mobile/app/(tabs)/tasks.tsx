import { Ionicons } from '@expo/vector-icons';
import type { ListTasksQuery } from '@pls/shared-types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  SearchInput,
  SecondaryButton,
} from '../../src/components/ui';
import { useFoldersList, useFolderTree } from '../../src/features/folders/hooks/useFolders';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import {
  FilterBottomSheet,
  type TaskFilterState,
} from '../../src/features/tasks/components/FilterBottomSheet';
import { TaskCard } from '../../src/features/tasks/components/TaskCard';
import { TaskFormModal } from '../../src/features/tasks/components/TaskFormModal';
import { useTasksList, useUpdateTask } from '../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import { getDayBoundaries } from '../../src/utils/date-boundaries';

type TaskViewTab = 'all' | 'today' | 'upcoming' | 'completed';

const VIEW_TABS: Array<{ id: TaskViewTab; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'today', label: 'Today' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'completed', label: 'Completed' },
];

const DEFAULT_FILTERS: TaskFilterState = {
  status: '',
  priority: '',
  folderId: '',
  tagId: '',
  sortBy: 'createdAt',
  sortOrder: 'desc',
};

export default function TasksTabScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ folderId?: string; tagId?: string }>();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const timeZone = user?.preferences.timezone || 'UTC';
  const boundaries = useMemo(() => getDayBoundaries(timeZone), [timeZone]);

  const [viewTab, setViewTab] = useState<TaskViewTab>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<TaskFilterState>(() => ({
    ...DEFAULT_FILTERS,
    folderId: typeof params.folderId === 'string' ? params.folderId : '',
    tagId: typeof params.tagId === 'string' ? params.tagId : '',
  }));
  const [filterOpen, setFilterOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => {
    if (typeof params.folderId === 'string' || typeof params.tagId === 'string') {
      setFilters((prev) => ({
        ...prev,
        folderId: typeof params.folderId === 'string' ? params.folderId : prev.folderId,
        tagId: typeof params.tagId === 'string' ? params.tagId : prev.tagId,
      }));
      setPage(1);
    }
  }, [params.folderId, params.tagId]);

  const query: ListTasksQuery = useMemo(() => {
    const q: ListTasksQuery = {
      page,
      limit: 20,
      sortBy: filters.sortBy,
      sortOrder: filters.sortOrder,
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.priority ? { priority: filters.priority } : {}),
      ...(filters.folderId ? { folderId: filters.folderId } : {}),
      ...(filters.tagId ? { tagId: filters.tagId } : {}),
    };

    if (viewTab === 'today') {
      q.dueAfter = boundaries.startOfTodayIso;
      q.dueBefore = boundaries.endOfTodayIso;
    } else if (viewTab === 'upcoming') {
      q.dueAfter = boundaries.startOfTomorrowIso;
      q.dueBefore = boundaries.endOfUpcomingIso;
    } else if (viewTab === 'completed') {
      q.status = 'completed';
    }

    return q;
  }, [viewTab, page, search, filters, boundaries]);

  const tasksQuery = useTasksList(query);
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

  const items = tasksQuery.data?.items ?? [];
  const meta = tasksQuery.data?.meta;
  const activeFilterCount =
    (filters.status ? 1 : 0) +
    (filters.priority ? 1 : 0) +
    (filters.folderId ? 1 : 0) +
    (filters.tagId ? 1 : 0);

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <View style={styles.topControls}>
        {/* View Tabs */}
        <View style={styles.tabRow}>
          {VIEW_TABS.map((t) => {
            const active = viewTab === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => {
                  setViewTab(t.id);
                  setPage(1);
                }}
                style={[
                  styles.tabChip,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '600',
                    color: active ? palette.primaryText : palette.text,
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Search + Filter + Create */}
        <View style={styles.searchRow}>
          <View style={styles.searchWrap}>
            <SearchInput
              value={search}
              onChangeText={(next) => {
                setSearch(next);
                setPage(1);
              }}
              placeholder="Search tasks..."
              accessibilityLabel="Search tasks"
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Open filters"
            onPress={() => setFilterOpen(true)}
            style={[
              styles.iconBtn,
              {
                backgroundColor: activeFilterCount > 0 ? palette.primary : palette.surface,
                borderColor: activeFilterCount > 0 ? palette.primary : palette.border,
              },
            ]}
          >
            <Ionicons
              name="options-outline"
              size={20}
              color={activeFilterCount > 0 ? palette.primaryText : palette.text}
            />
          </Pressable>
          <PrimaryButton
            label="+ Add"
            onPress={() => setFormOpen(true)}
            style={styles.addBtn}
          />
        </View>
      </View>

      {tasksQuery.isLoading ? (
        <LoadingIndicator label="Loading tasks..." />
      ) : tasksQuery.isError ? (
        <View style={styles.padded}>
          <ErrorMessage
            message="Failed to load tasks."
            onRetry={() => void tasksQuery.refetch()}
          />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={tasksQuery.isRefetching}
              onRefresh={() => void tasksQuery.refetch()}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="checkbox-outline"
              title="No tasks found"
              description="Create a task or adjust your filters."
            />
          }
          renderItem={({ item }) => (
            <TaskCard
              task={item}
              timeZone={timeZone}
              startOfTodayIso={boundaries.startOfTodayIso}
              folderMap={folderMap}
              tagMap={tagMap}
              onPress={() =>
                router.push({ pathname: '/tasks/[id]', params: { id: item.id } })
              }
              onToggleComplete={() =>
                void updateTask.mutateAsync({
                  id: item.id,
                  input: {
                    status: item.status === 'completed' ? 'todo' : 'completed',
                  },
                })
              }
            />
          )}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          ListFooterComponent={
            meta && meta.totalPages > 1 ? (
              <View style={styles.paginationRow}>
                <SecondaryButton
                  label="Previous"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                  style={styles.pageBtn}
                />
                <Text style={{ color: palette.textMuted, fontSize: 13 }}>
                  Page {meta.page} of {meta.totalPages}
                </Text>
                <SecondaryButton
                  label="Next"
                  disabled={page >= meta.totalPages}
                  onPress={() => setPage((p) => Math.min(meta.totalPages, p + 1))}
                  style={styles.pageBtn}
                />
              </View>
            ) : undefined
          }
        />
      )}

      <FilterBottomSheet
        visible={filterOpen}
        filters={filters}
        folders={foldersQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onReset={() => {
          setFilters(DEFAULT_FILTERS);
          setPage(1);
        }}
        onClose={() => setFilterOpen(false)}
      />

      <TaskFormModal
        visible={formOpen}
        task={null}
        folderTree={folderTreeQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        defaultFolderId={filters.folderId || undefined}
        defaultTagId={filters.tagId || undefined}
        onClose={() => setFormOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topControls: { padding: 16, paddingBottom: 10, gap: 10 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tabChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchWrap: { flex: 1 },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtn: { height: 44, paddingHorizontal: 14 },
  padded: { padding: 16 },
  listContent: { padding: 16, paddingTop: 6, paddingBottom: 28 },
  separator: { height: 10 },
  paginationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  pageBtn: { height: 38, paddingHorizontal: 14 },
});
