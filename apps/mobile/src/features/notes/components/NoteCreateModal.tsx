import { ApiClientError } from '@pls/api-client';
import type { Note, RoadmapNodeTree, Task } from '@pls/shared-types';
import { createNoteSchema } from '@pls/shared-validation';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { useCreateNote } from '../hooks/useNotes';

export function NoteCreateModal({
  visible,
  tasks,
  topicOptions,
  defaultTaskId,
  defaultRoadmapNodeId,
  onCreated,
  onClose,
}: {
  visible: boolean;
  tasks: Task[];
  topicOptions: Array<{ id: string; title: string }>;
  defaultTaskId?: string;
  defaultRoadmapNodeId?: string;
  onCreated: (note: Note) => void;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createNote = useCreateNote();

  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [taskId, setTaskId] = useState<string | null>(null);
  const [roadmapNodeId, setRoadmapNodeId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitle('');
    setContent('');
    setTaskId(defaultTaskId ?? null);
    setRoadmapNodeId(defaultRoadmapNodeId ?? null);
    setFormError(null);
  }, [visible, defaultTaskId, defaultRoadmapNodeId]);

  async function handleCreate() {
    if (createNote.isPending) return;
    setFormError(null);

    const parsed = createNoteSchema.safeParse({
      title: title.trim(),
      content,
      taskId,
      roadmapNodeId,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten();
      setFormError(
        flat.fieldErrors.title?.[0] ??
          flat.formErrors[0] ??
          'Link this note to a task or roadmap topic.',
      );
      return;
    }

    try {
      const created = await createNote.mutateAsync(parsed.data);
      onCreated(created);
      onClose();
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : 'Failed to create note');
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.modal,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.heading, { color: palette.text }]}>New Note</Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {formError ? <ErrorMessage message={formError} /> : null}

            <TextInputField
              label="Title"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. CAP Theorem Summary"
            />

            <TextInputField
              label="Initial Markdown Content"
              value={content}
              onChangeText={setContent}
              placeholder="# Heading..."
              multiline
              numberOfLines={4}
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Link to Task</Text>
              <View style={styles.chips}>
                <Pressable
                  onPress={() => setTaskId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: taskId === null ? palette.primary : palette.surfaceMuted,
                      borderColor: taskId === null ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      color: taskId === null ? palette.primaryText : palette.text,
                    }}
                  >
                    None
                  </Text>
                </Pressable>
                {tasks.slice(0, 10).map((t) => {
                  const active = taskId === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setTaskId(t.id)}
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
                          fontSize: 12,
                          color: active ? palette.primaryText : palette.text,
                        }}
                      >
                        {t.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {topicOptions.length > 0 ? (
              <View style={styles.group}>
                <Text style={[styles.label, { color: palette.text }]}>Link to Roadmap Topic</Text>
                <View style={styles.chips}>
                  <Pressable
                    onPress={() => setRoadmapNodeId(null)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          roadmapNodeId === null ? palette.primary : palette.surfaceMuted,
                        borderColor:
                          roadmapNodeId === null ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontSize: 12,
                        color: roadmapNodeId === null ? palette.primaryText : palette.text,
                      }}
                    >
                      None
                    </Text>
                  </Pressable>
                  {topicOptions.slice(0, 10).map((opt) => {
                    const active = roadmapNodeId === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        onPress={() => setRoadmapNodeId(opt.id)}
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
                            fontSize: 12,
                            color: active ? palette.primaryText : palette.text,
                          }}
                        >
                          {opt.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <PrimaryButton
            label="Create & Open Editor"
            onPress={() => void handleCreate()}
            loading={createNote.isPending}
            disabled={createNote.isPending}
          />
        </View>
      </View>
    </Modal>
  );
}

export type TopicOptionHelper = RoadmapNodeTree;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.6)', justifyContent: 'flex-end' },
  modal: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    padding: 20,
    maxHeight: '88%',
    gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 18, fontWeight: '700' },
  closeBtn: { height: 34, paddingHorizontal: 12 },
  scroll: { gap: 14, paddingBottom: 12 },
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
});
