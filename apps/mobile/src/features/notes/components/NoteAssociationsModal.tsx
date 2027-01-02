import { ApiClientError } from '@pls/api-client';
import type { Folder, Note, Tag, Task } from '@pls/shared-types';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { apiClient } from '../../../lib/api';
import { useMobileTheme } from '../../../theme/colors';
import { getOfflineDb } from '../../offline/db/offline-db';
import { upsertLocalEntity } from '../../offline/db/offline-repository';
import { getActiveUserId } from '../../offline/hooks/offline-query-helpers';
import { noteKeys } from '../hooks/useNotes';
import { validateNoteAssociations } from '../utils/notes-helpers';

export function NoteAssociationsModal({
  visible,
  note,
  folders,
  tags,
  tasks,
  topicOptions,
  isOnline,
  onSaved,
  onClose,
}: {
  visible: boolean;
  note: Note;
  folders: Folder[];
  tags: Tag[];
  tasks: Task[];
  topicOptions: Array<{ id: string; title: string }>;
  isOnline: boolean;
  onSaved?: (updated: Note) => void;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const queryClient = useQueryClient();

  const [folderIds, setFolderIds] = useState<string[]>(note.folderIds);
  const [tagIds, setTagIds] = useState<string[]>(note.tagIds);
  const [taskId, setTaskId] = useState<string | null>(note.taskId);
  const [roadmapNodeId, setRoadmapNodeId] = useState<string | null>(note.roadmapNodeId);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setFolderIds(note.folderIds);
    setTagIds(note.tagIds);
    setTaskId(note.taskId);
    setRoadmapNodeId(note.roadmapNodeId);
    setSearch('');
    setFormError(null);
  }, [visible, note]);

  const queryLower = search.trim().toLowerCase();

  const filteredFolders = useMemo(
    () =>
      queryLower ? folders.filter((f) => f.name.toLowerCase().includes(queryLower)) : folders,
    [folders, queryLower],
  );
  const filteredTags = useMemo(
    () => (queryLower ? tags.filter((t) => t.name.toLowerCase().includes(queryLower)) : tags),
    [tags, queryLower],
  );
  const filteredTasks = useMemo(
    () => (queryLower ? tasks.filter((t) => t.title.toLowerCase().includes(queryLower)) : tasks),
    [tasks, queryLower],
  );
  const filteredTopics = useMemo(
    () =>
      queryLower
        ? topicOptions.filter((t) => t.title.toLowerCase().includes(queryLower))
        : topicOptions,
    [topicOptions, queryLower],
  );

  function toggleMulti(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((item) => item !== id) : [...list, id]);
  }

  async function handleSave() {
    if (saving) return;
    setFormError(null);

    const validationError = validateNoteAssociations({ taskId, roadmapNodeId });
    if (validationError) {
      setFormError(validationError);
      return;
    }

    if (!isOnline) {
      setFormError(
        'Association changes require an internet connection. Your selections are preserved.',
      );
      return;
    }

    setSaving(true);
    try {
      const updated = (
        await apiClient.updateNote(note.id, {
          folderIds,
          tagIds,
          taskId,
          roadmapNodeId,
        })
      ).data;

      const userId = getActiveUserId();
      if (userId) {
        const db = await getOfflineDb();
        await upsertLocalEntity(db, userId, 'note', updated, 'synced', null, updated.updatedAt);
      }

      queryClient.setQueryData(noteKeys.detail(note.id), updated);
      await queryClient.invalidateQueries({ queryKey: noteKeys.all });
      onSaved?.(updated);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof ApiClientError
          ? err.message
          : 'Failed to update note associations. Please try again.',
      );
    } finally {
      setSaving(false);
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
            <Text style={[styles.heading, { color: palette.text }]}>Note Associations</Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          {!isOnline ? (
            <View
              style={[
                styles.offlineBanner,
                { borderColor: palette.dangerBorder, backgroundColor: palette.dangerBg },
              ]}
            >
              <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '600' }}>
                Offline: Association updates require connectivity and will not be saved until online.
              </Text>
            </View>
          ) : null}

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {formError ? <ErrorMessage message={formError} /> : null}

            <TextInputField
              label="Search associations"
              value={search}
              onChangeText={setSearch}
              placeholder="Search folders, tags, tasks, or topics..."
            />

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Folders</Text>
              {folderIds.length > 0 ? (
                <Pressable onPress={() => setFolderIds([])}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Clear ({folderIds.length})
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredFolders.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No folders available.</Text>
              ) : (
                filteredFolders.map((folder) => {
                  const active = folderIds.includes(folder.id);
                  return (
                    <Pressable
                      key={folder.id}
                      onPress={() => toggleMulti(folderIds, folder.id, setFolderIds)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? palette.primary : palette.border,
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        {folder.name}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Tags</Text>
              {tagIds.length > 0 ? (
                <Pressable onPress={() => setTagIds([])}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Clear ({tagIds.length})
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredTags.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No tags available.</Text>
              ) : (
                filteredTags.map((tag) => {
                  const active = tagIds.includes(tag.id);
                  return (
                    <Pressable
                      key={tag.id}
                      onPress={() => toggleMulti(tagIds, tag.id, setTagIds)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? palette.primary : palette.border,
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                      >
                        #{tag.name}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Linked Task</Text>
              {taskId ? (
                <Pressable onPress={() => setTaskId(null)}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Unlink
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredTasks.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No tasks available.</Text>
              ) : (
                filteredTasks.slice(0, 20).map((task) => {
                  const active = taskId === task.id;
                  return (
                    <Pressable
                      key={task.id}
                      onPress={() => setTaskId(active ? null : task.id)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? palette.primary : palette.border,
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                        numberOfLines={1}
                      >
                        {task.title}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>
                Linked Roadmap Topic
              </Text>
              {roadmapNodeId ? (
                <Pressable onPress={() => setRoadmapNodeId(null)}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Unlink
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredTopics.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No topics available.</Text>
              ) : (
                filteredTopics.slice(0, 20).map((topic) => {
                  const active = roadmapNodeId === topic.id;
                  return (
                    <Pressable
                      key={topic.id}
                      onPress={() => setRoadmapNodeId(active ? null : topic.id)}
                      style={[
                        styles.chip,
                        {
                          borderColor: active ? palette.primary : palette.border,
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? palette.primaryText : palette.text,
                          fontSize: 12,
                          fontWeight: '600',
                        }}
                        numberOfLines={1}
                      >
                        {topic.title}
                      </Text>
                    </Pressable>
                  );
                })
              )}
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <SecondaryButton label="Cancel" onPress={onClose} style={styles.footerBtn} />
            <PrimaryButton
              label={saving ? 'Saving...' : 'Save Links'}
              onPress={() => void handleSave()}
              disabled={saving}
              style={styles.footerBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modal: {
    maxHeight: '88%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
  },
  offlineBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  scroll: {
    gap: 12,
    paddingBottom: 12,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    maxWidth: '100%',
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 4,
  },
  footerBtn: {
    flex: 1,
  },
});
