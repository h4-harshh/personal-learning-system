import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  AppHeader,
  Card,
  ErrorMessage,
  LoadingIndicator,
  ScreenContainer,
  SecondaryButton,
} from '../../src/components/ui';
import { MarkdownPreview } from '../../src/features/notes/components/MarkdownPreview';
import { useNoteAutosave } from '../../src/features/notes/hooks/useNoteAutosave';
import { useNoteDetail } from '../../src/features/notes/hooks/useNotes';
import { useMobileTheme } from '../../src/theme/colors';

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
  const [mode, setMode] = useState<'edit' | 'preview'>('edit');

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

  return (
    <ScreenContainer keyboardAware>
      <AppHeader
        title="Note Editor"
        subtitle={statusText}
        onBack={() => void handleBack()}
        rightAction={
          <SecondaryButton
            label={mode === 'edit' ? 'Preview' : 'Edit'}
            onPress={() => setMode((m) => (m === 'edit' ? 'preview' : 'edit'))}
            style={styles.modeBtn}
          />
        }
      />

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
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  modeBtn: { height: 36, paddingHorizontal: 12 },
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
