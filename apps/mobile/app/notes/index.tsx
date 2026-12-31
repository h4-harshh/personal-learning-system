import { Ionicons } from '@expo/vector-icons';
import type { Note } from '@pls/shared-types';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  ScreenContainer,
  SearchInput,
} from '../../src/components/ui';
import { NoteCreateModal } from '../../src/features/notes/components/NoteCreateModal';
import { useDeleteNote, useNotesList } from '../../src/features/notes/hooks/useNotes';
import { useRoadmapNodesTree, useRoadmapsList } from '../../src/features/roadmaps/hooks/useRoadmaps';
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
  const [createOpen, setCreateOpen] = useState(false);
  const [deletingNote, setDeletingNote] = useState<Note | null>(null);

  const notesQuery = useNotesList({
    page: 1,
    limit: 50,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(typeof params.taskId === 'string' ? { taskId: params.taskId } : {}),
    ...(typeof params.roadmapNodeId === 'string'
      ? { roadmapNodeId: params.roadmapNodeId }
      : {}),
  });

  const tasksQuery = useTasksList({ page: 1, limit: 30, sortBy: 'createdAt', sortOrder: 'desc' });
  const roadmapsQuery = useRoadmapsList();
  const firstRoadmapId = roadmapsQuery.data?.[0]?.id ?? '';
  const firstTreeQuery = useRoadmapNodesTree(firstRoadmapId);
  const deleteNote = useDeleteNote();

  const topicOptions = useMemo(
    () =>
      flattenRoadmapTree(firstTreeQuery.data ?? []).map(({ node }) => ({
        id: node.id,
        title: node.title,
      })),
    [firstTreeQuery.data],
  );

  const notes = notesQuery.data?.items ?? [];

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

      <View style={styles.searchBox}>
        <SearchInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search notes..."
          accessibilityLabel="Search notes"
        />
      </View>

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
              title="No notes found"
              description="Tap + Note to write a Markdown note linked to a task or roadmap topic."
            />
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
                <Text style={[styles.meta, { color: palette.textMuted }]}>
                  Updated {formatDueDate(item.updatedAt, timeZone)}
                </Text>
              </Pressable>
            </View>
          )}
        />
      )}

      <NoteCreateModal
        visible={createOpen}
        tasks={tasksQuery.data?.items ?? []}
        topicOptions={topicOptions}
        defaultTaskId={typeof params.taskId === 'string' ? params.taskId : undefined}
        defaultRoadmapNodeId={
          typeof params.roadmapNodeId === 'string' ? params.roadmapNodeId : undefined
        }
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
  searchBox: { marginBottom: 12 },
  list: { paddingBottom: 28 },
  sep: { height: 10 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 6 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  titleWrap: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700' },
  delBtn: { padding: 4 },
  preview: { fontSize: 13, lineHeight: 18 },
  meta: { fontSize: 11, marginTop: 6 },
});
