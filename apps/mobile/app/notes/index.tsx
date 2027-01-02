import { Ionicons } from '@expo/vector-icons';
import type { Note } from '@pls/shared-types';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  ScreenContainer,
  SearchInput,
  SecondaryButton,
} from '../../src/components/ui';
import { useFoldersList } from '../../src/features/folders/hooks/useFolders';
import { NoteCreateModal } from '../../src/features/notes/components/NoteCreateModal';
import { NotesFilterModal } from '../../src/features/notes/components/NotesFilterModal';
import { useDeleteNote, useNotesList } from '../../src/features/notes/hooks/useNotes';
import {
  countActiveNoteFilters,
  NOTE_SORT_OPTIONS,
  type NoteFilterState,
  type NoteSortOption,
  sortNotes,
} from '../../src/features/notes/utils/notes-helpers';
import { useRoadmapsList, useRoadmapsNodeTrees } from '../../src/features/roadmaps/hooks/useRoadmaps';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import { useTasksList } from '../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import { formatDueDate } from '../../src/utils/date-boundaries';
import { flattenRoadmapTree } from '../../src/utils/roadmap-helpers';

export default function NotesListScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ taskId?: string; roadmapNodeId?: string }>();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const timeZone = user?.preferences.timezone || 'UTC';

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [sortBy, setSortBy] = useState<NoteSortOption>('newest');
  const [filters, setFilters] = useState<NoteFilterState>(() => ({
    ...(typeof params.taskId === 'string' ? { taskId: params.taskId } : {}),
    ...(typeof params.roadmapNodeId === 'string' ? { roadmapNodeId: params.roadmapNodeId } : {}),
  }));
  const [filterOpen, setFilterOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);

  useEffect(() => {
    setPage(1);
  }, [search, filters, sortBy]);

  const notesQuery = useNotesList({
    page,
    limit: 20,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(filters.folderId ? { folderId: filters.folderId } : {}),
    ...(filters.tagId ? { tagId: filters.tagId } : {}),
    ...(filters.taskId ? { taskId: filters.taskId } : {}),
    ...(filters.roadmapNodeId ? { roadmapNodeId: filters.roadmapNodeId } : {}),
  });

  const foldersQuery = useFoldersList();
  const tagsQuery = useTagsList();
  const tasksQuery = useTasksList({ page: 1, limit: 100, sortBy: 'createdAt', sortOrder: 'desc' });
  const roadmapsQuery = useRoadmapsList();
  const roadmapIds = useMemo(
    () => (roadmapsQuery.data ?? []).map((r) => r.id),
    [roadmapsQuery.data],
  );
  const trees = useRoadmapsNodeTrees(roadmapIds);
  const deleteNote = useDeleteNote();

  const topicOptions = useMemo(
    () =>
      trees.flatMap((t) =>
        flattenRoadmapTree(t.data ?? []).map(({ node }) => ({
          id: node.id,
          title: node.title,
        })),
      ),
    [trees],
  );

  const folders = foldersQuery.data ?? [];
  const tags = tagsQuery.data ?? [];
  const tasks = tasksQuery.data?.items ?? [];

  const folderNameById = useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders],
  );
  const tagNameById = useMemo(() => new Map(tags.map((t) => [t.id, t.name])), [tags]);
  const taskTitleById = useMemo(
    () => new Map(tasks.map((t) => [t.id, t.title])),
    [tasks],
  );
  const topicTitleById = useMemo(
    () => new Map(topicOptions.map((t) => [t.id, t.title])),
    [topicOptions],
  );

  const rawNotes = notesQuery.data?.items ?? [];
  const notes = useMemo(() => sortNotes(rawNotes, sortBy), [rawNotes, sortBy]);
  const meta = notesQuery.data?.meta;
  const activeFilterCount = countActiveNoteFilters(filters);
  const sortLabel =
    NOTE_SORT_OPTIONS.find((opt) => opt.value === sortBy)?.label ?? 'Recently Updated';

  function resetAllFilters() {
    setFilters({});
    setSortBy('newest');
    setSearch('');
  }

  return (
    <ScreenContainer>
      <AppHeader
        title="Notes"
        subtitle="Markdown notes linked to tasks & topics"
        onBack={() => router.back()}
        rightAction={
          <PrimaryButton
            label="+ Note"
            onPress={() => setCreateOpen(true)}
            style={styles.addBtn}
          />
        }
      />

      <View style={styles.searchRow}>
        <View style={styles.searchInputWrap}>
          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search notes..."
            accessibilityLabel="Search notes"
          />
        </View>
        <SecondaryButton
          label={activeFilterCount > 0 ? `Filter (${activeFilterCount})` : 'Filter'}
          onPress={() => setFilterOpen(true)}
          style={styles.filterBtn}
        />
      </View>

      <View style={styles.sortSummaryRow}>
        <Text style={[styles.sortLabel, { color: palette.textMuted }]}>
          Sort: {sortLabel}
        </Text>
        {activeFilterCount > 0 || search.trim() ? (
          <Pressable onPress={resetAllFilters}>
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
              Reset all
            </Text>
          </Pressable>
        ) : null}
      </View>

      {activeFilterCount > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.activeChips}
          style={styles.activeChipsScroll}
        >
          {filters.folderId ? (
            <Pressable
              onPress={() => setFilters((prev) => ({ ...prev, folderId: undefined }))}
              style={[
                styles.activeChip,
                { borderColor: palette.primary, backgroundColor: palette.primary },
              ]}
            >
              <Text style={{ color: palette.primaryText, fontSize: 12, fontWeight: '600' }}>
                Folder: {folderNameById.get(filters.folderId) ?? 'Selected'} ×
              </Text>
            </Pressable>
          ) : null}
          {filters.tagId ? (
            <Pressable
              onPress={() => setFilters((prev) => ({ ...prev, tagId: undefined }))}
              style={[
                styles.activeChip,
                { borderColor: palette.primary, backgroundColor: palette.primary },
              ]}
            >
              <Text style={{ color: palette.primaryText, fontSize: 12, fontWeight: '600' }}>
                Tag: #{tagNameById.get(filters.tagId) ?? 'Selected'} ×
              </Text>
            </Pressable>
          ) : null}
          {filters.taskId ? (
            <Pressable
              onPress={() => setFilters((prev) => ({ ...prev, taskId: undefined }))}
              style={[
                styles.activeChip,
                { borderColor: palette.primary, backgroundColor: palette.primary },
              ]}
            >
              <Text style={{ color: palette.primaryText, fontSize: 12, fontWeight: '600' }}>
                Task: {taskTitleById.get(filters.taskId) ?? 'Linked'} ×
              </Text>
            </Pressable>
          ) : null}
          {filters.roadmapNodeId ? (
            <Pressable
              onPress={() => setFilters((prev) => ({ ...prev, roadmapNodeId: undefined }))}
              style={[
                styles.activeChip,
                { borderColor: palette.primary, backgroundColor: palette.primary },
              ]}
            >
              <Text style={{ color: palette.primaryText, fontSize: 12, fontWeight: '600' }}>
                Topic: {topicTitleById.get(filters.roadmapNodeId) ?? 'Linked'} ×
              </Text>
            </Pressable>
          ) : null}
        </ScrollView>
      ) : null}

      {notesQuery.isLoading ? (
        <LoadingIndicator label="Loading notes..." />
      ) : notesQuery.isError ? (
        <ErrorMessage
          message="Failed to load notes."
          onRetry={() => void notesQuery.refetch()}
        />
      ) : (
        <FlatList
          data={notes}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={notesQuery.isRefetching}
              onRefresh={() => void notesQuery.refetch()}
            />
          }
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="document-text-outline"
              title={
                activeFilterCount > 0 || search.trim()
                  ? 'No matching notes'
                  : 'No notes found'
              }
              description={
                activeFilterCount > 0 || search.trim()
                  ? 'Try adjusting or resetting your search and filters.'
                  : 'Tap + Note to write a Markdown note linked to a task or roadmap topic.'
              }
            />
          }
          ListFooterComponent={
            meta && meta.totalPages > 1 ? (
              <View style={styles.pagination}>
                <SecondaryButton
                  label="Previous"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                  style={styles.pageBtn}
                />
                <Text style={[styles.pageLabel, { color: palette.textMuted }]}>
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
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          renderItem={({ item }) => (
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.cardTop}>
                <Pressable
                  onPress={() => router.push(`/notes/${item.id}` as Href)}
                  style={styles.titleWrap}
                >
                  <Text style={[styles.title, { color: palette.text }]} numberOfLines={1}>
                    {item.title}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityLabel={`Delete ${item.title}`}
                  onPress={() => setDeletingNote(item)}
                  style={styles.delBtn}
                >
                  <Ionicons name="trash-outline" size={16} color={palette.danger} />
                </Pressable>
              </View>

              <Pressable onPress={() => router.push(`/notes/${item.id}` as Href)}>
                <Text style={[styles.preview, { color: palette.textMuted }]} numberOfLines={2}>
                  {item.content.trim() || 'Empty note'}
                </Text>
                {item.folderIds.length > 0 || item.tagIds.length > 0 ? (
                  <View style={styles.cardBadges}>
                    {item.folderIds.slice(0, 2).map((fid) => (
                      <View
                        key={fid}
                        style={[
                          styles.badge,
                          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                        ]}
                      >
                        <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                          {folderNameById.get(fid) ?? 'Folder'}
                        </Text>
                      </View>
                    ))}
                    {item.tagIds.slice(0, 2).map((tid) => (
                      <View
                        key={tid}
                        style={[
                          styles.badge,
                          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                        ]}
                      >
                        <Text style={{ color: palette.primary, fontSize: 11 }}>
                          #{tagNameById.get(tid) ?? 'tag'}
                        </Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  Updated {formatDueDate(item.updatedAt, timeZone)}
                </Text>
              </Pressable>
            </View>
          )}
        />
      )}

      <NotesFilterModal
        visible={filterOpen}
        filters={filters}
        sortBy={sortBy}
        folders={folders}
        tags={tags}
        tasks={tasks}
        topicOptions={topicOptions}
        onApply={(nextFilters, nextSort) => {
          setFilters(nextFilters);
          setSortBy(nextSort);
        }}
        onReset={resetAllFilters}
        onClose={() => setFilterOpen(false)}
      />

      <NoteCreateModal
        visible={createOpen}
        tasks={tasks}
        topicOptions={topicOptions}
        defaultTaskId={filters.taskId}
        defaultRoadmapNodeId={filters.roadmapNodeId}
        onCreated={(created) => router.push(`/notes/${created.id}` as Href)}
        onClose={() => setCreateOpen(false)}
      />

      <ConfirmationDialog
        visible={Boolean(deletingNote)}
        title="Delete Note"
        description={`Delete "${deletingNote?.title}"?`}
        confirmLabel="Delete"
        loading={deleteNote.isPending}
        onCancel={() => setDeletingNote(null)}
        onConfirm={() => {
          if (!deletingNote) return;
          void deleteNote.mutateAsync(deletingNote.id).then(() => setDeletingNote(null));
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  addBtn: { height: 38, paddingHorizontal: 12 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
  searchInputWrap: { flex: 1 },
  filterBtn: { height: 42, paddingHorizontal: 12 },
  sortSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sortLabel: { fontSize: 12, fontWeight: '600' },
  activeChipsScroll: { maxHeight: 38, marginBottom: 10 },
  activeChips: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  activeChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  list: { paddingBottom: 28 },
  sep: { height: 10 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleWrap: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  delBtn: { padding: 4 },
  preview: { fontSize: 13, lineHeight: 18 },
  cardBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  badge: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  meta: { fontSize: 11, marginTop: 6 },
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 14,
  },
  pageBtn: { minHeight: 36, paddingHorizontal: 12 },
  pageLabel: { fontSize: 12, fontWeight: '600' },
});
