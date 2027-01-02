import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  AppHeader,
  Card,
  ErrorMessage,
  LoadingIndicator,
  ScreenContainer,
  SecondaryButton,
} from '../../src/components/ui';
import { useFoldersList } from '../../src/features/folders/hooks/useFolders';
import { MarkdownPreview } from '../../src/features/notes/components/MarkdownPreview';
import { NoteAssociationsModal } from '../../src/features/notes/components/NoteAssociationsModal';
import { useNoteAutosave } from '../../src/features/notes/hooks/useNoteAutosave';
import { useNoteDetail } from '../../src/features/notes/hooks/useNotes';
import { useSyncStore } from '../../src/features/offline/store/sync-store';
import { useRoadmapsList, useRoadmapsNodeTrees } from '../../src/features/roadmaps/hooks/useRoadmaps';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import { useTasksList } from '../../src/features/tasks/hooks/useTasks';
import { useMobileTheme } from '../../src/theme/colors';
import { flattenRoadmapTree } from '../../src/utils/roadmap-helpers';

const TOOLBAR_SNIPPETS: Array<{ label: string; snippet: string }> = [
  { label: 'H1', snippet: '\n# ' },
  { label: 'H2', snippet: '\n## ' },
  { label: 'Bold', snippet: '**bold**' },
  { label: 'Italic', snippet: '*italic*' },
  { label: 'List', snippet: '\n- ' },
  { label: '1.', snippet: '\n1. ' },
  { label: 'Check', snippet: '\n- [ ] ' },
  { label: 'Code', snippet: '`code`' },
  { label: 'Block', snippet: '\n```\n\n```' },
  { label: 'Link', snippet: '[label](https://example.com)' },
];

export default function NoteEditorScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useMobileTheme();

  const noteQuery = useNoteDetail(id);
  const autosave = useNoteAutosave(noteQuery.data ?? null);
  const isOnline = useSyncStore((s) => s.isOnline);
  const foldersQuery = useFoldersList();
  const tagsQuery = useTagsList();
  const tasksQuery = useTasksList({ page: 1, limit: 100 });
  const roadmapsQuery = useRoadmapsList();
  const roadmapIds = useMemo(
    () => (roadmapsQuery.data ?? []).map((r) => r.id),
    [roadmapsQuery.data],
  );
  const trees = useRoadmapsNodeTrees(roadmapIds);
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

  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [associationsOpen, setAssociationsOpen] = useState(false);

  const handleBack = useCallback(async () => {
    await autosave.flushPendingSave();
    router.back();
  }, [autosave, router]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      void handleBack();
      return true;
    });
    return () => sub.remove();
  }, [handleBack]);

  if (noteQuery.isLoading) {
    return (
      <ScreenContainer>
        <LoadingIndicator label="Loading note..." />
      </ScreenContainer>
    );
  }

  if (noteQuery.isError || !noteQuery.data) {
    return (
      <ScreenContainer>
        <AppHeader title="Note" onBack={() => router.back()} />
        <ErrorMessage
          message="Unable to load note."
          onRetry={() => void noteQuery.refetch()}
        />
      </ScreenContainer>
    );
  }

  const statusText =
    autosave.status === 'saving'
      ? 'Saving...'
      : autosave.status === 'saved'
        ? 'Saved'
        : autosave.status === 'dirty'
          ? 'Unsaved changes'
          : autosave.status === 'error'
            ? 'Save failed'
            : 'Up to date';

  const note = noteQuery.data;
  const folderNameById = new Map((foldersQuery.data ?? []).map((f) => [f.id, f.name]));
  const tagNameById = new Map((tagsQuery.data ?? []).map((t) => [t.id, t.name]));
  const taskTitleById = new Map((tasksQuery.data?.items ?? []).map((t) => [t.id, t.title]));
  const topicTitleById = new Map(topicOptions.map((t) => [t.id, t.title]));

  return (
    <ScreenContainer keyboardAware>
      <AppHeader
        title="Note Editor"
        subtitle={statusText}
        onBack={() => void handleBack()}
        rightAction={
          <View style={styles.headerActions}>
            <SecondaryButton
              label="Links"
              onPress={() => setAssociationsOpen(true)}
              style={styles.modeBtn}
            />
            <SecondaryButton
              label={mode === 'edit' ? 'Preview' : 'Edit'}
              onPress={() => setMode((m) => (m === 'edit' ? 'preview' : 'edit'))}
              style={styles.modeBtn}
            />
          </View>
        }
      />

      <Pressable
        onPress={() => setAssociationsOpen(true)}
        style={[
          styles.linksBar,
          { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
        ]}
      >
        <Text style={[styles.linksBarText, { color: palette.textMuted }]} numberOfLines={2}>
          {[
            note.taskId ? `Task: ${taskTitleById.get(note.taskId) ?? 'Linked'}` : null,
            note.roadmapNodeId
              ? `Topic: ${topicTitleById.get(note.roadmapNodeId) ?? 'Linked'}`
              : null,
            note.folderIds.length > 0
              ? `Folders: ${note.folderIds.map((fid) => folderNameById.get(fid) ?? 'Folder').join(', ')}`
              : null,
            note.tagIds.length > 0
              ? `Tags: ${note.tagIds.map((tid) => `#${tagNameById.get(tid) ?? 'tag'}`).join(' ')}`
              : null,
          ]
            .filter(Boolean)
            .join(' • ') || 'Tap to manage folder, tag, task & topic links'}
        </Text>
      </Pressable>

      {autosave.status === 'error' && autosave.errorMessage ? (
        <View style={styles.errorWrap}>
          <ErrorMessage message={autosave.errorMessage} onRetry={autosave.retrySave} />
        </View>
      ) : null}

      <TextInput
        accessibilityLabel="Note title"
        value={autosave.title}
        onChangeText={autosave.handleTitleChange}
        placeholder="Note title"
        placeholderTextColor={palette.textMuted}
        style={[
          styles.titleInput,
          { color: palette.text, borderBottomColor: palette.border },
        ]}
      />

      {mode === 'edit' ? (
        <>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.toolbar}
            style={styles.toolbarScroll}
          >
            {TOOLBAR_SNIPPETS.map((item) => (
              <Pressable
                key={item.label}
                onPress={() =>
                  autosave.handleContentChange(`${autosave.content}${item.snippet}`)
                }
                style={[
                  styles.toolBtn,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>

          <TextInput
            accessibilityLabel="Markdown content"
            value={autosave.content}
            onChangeText={autosave.handleContentChange}
            placeholder="Write Markdown notes..."
            placeholderTextColor={palette.textMuted}
            multiline
            textAlignVertical="top"
            style={[
              styles.editor,
              {
                color: palette.text,
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          />
        </>
      ) : (
        <ScrollView contentContainerStyle={styles.previewScroll}>
          <Card>
            <MarkdownPreview content={autosave.content} />
          </Card>
        </ScrollView>
      )}

      <NoteAssociationsModal
        visible={associationsOpen}
        note={note}
        folders={foldersQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        tasks={tasksQuery.data?.items ?? []}
        topicOptions={topicOptions}
        isOnline={isOnline}
        onClose={() => setAssociationsOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row', gap: 6 },
  modeBtn: { height: 36, paddingHorizontal: 12 },
  linksBar: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  linksBarText: { fontSize: 12, fontWeight: '500' },
  errorWrap: { marginBottom: 10 },
  titleInput: {
    fontSize: 20,
    fontWeight: '700',
    paddingVertical: 10,
    borderBottomWidth: 1,
    marginBottom: 10,
  },
  toolbarScroll: { maxHeight: 42, marginBottom: 10 },
  toolbar: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  toolBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  editor: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    lineHeight: 22,
  },
  previewScroll: { paddingBottom: 28 },
});
