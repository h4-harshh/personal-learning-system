import type { Folder, Tag, Task } from '@pls/shared-types';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, SecondaryButton, TextInputField } from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import {
  NOTE_SORT_OPTIONS,
  type NoteFilterState,
  type NoteSortOption,
} from '../utils/notes-helpers';

export function NotesFilterModal({
  visible,
  filters,
  sortBy,
  folders,
  tags,
  tasks,
  topicOptions,
  onApply,
  onReset,
  onClose,
}: {
  visible: boolean;
  filters: NoteFilterState;
  sortBy: NoteSortOption;
  folders: Folder[];
  tags: Tag[];
  tasks: Task[];
  topicOptions: Array<{ id: string; title: string }>;
  onApply: (nextFilters: NoteFilterState, nextSort: NoteSortOption) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const [draftFilters, setDraftFilters] = useState<NoteFilterState>(filters);
  const [draftSort, setDraftSort] = useState<NoteSortOption>(sortBy);
  const [optionSearch, setOptionSearch] = useState('');

  useEffect(() => {
    if (!visible) return;
    setDraftFilters(filters);
    setDraftSort(sortBy);
    setOptionSearch('');
  }, [visible, filters, sortBy]);

  const queryLower = optionSearch.trim().toLowerCase();

  const filteredFolders = useMemo(
    () =>
      queryLower
        ? folders.filter((f) => f.name.toLowerCase().includes(queryLower))
        : folders,
    [folders, queryLower],
  );
  const filteredTags = useMemo(
    () =>
      queryLower ? tags.filter((t) => t.name.toLowerCase().includes(queryLower)) : tags,
    [tags, queryLower],
  );
  const filteredTasks = useMemo(
    () =>
      queryLower ? tasks.filter((t) => t.title.toLowerCase().includes(queryLower)) : tasks,
    [tasks, queryLower],
  );
  const filteredTopics = useMemo(
    () =>
      queryLower
        ? topicOptions.filter((t) => t.title.toLowerCase().includes(queryLower))
        : topicOptions,
    [topicOptions, queryLower],
  );

  function toggleSingle(key: keyof NoteFilterState, id: string | undefined) {
    setDraftFilters((prev) => ({
      ...prev,
      [key]: prev[key] === id ? undefined : id,
    }));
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
            <Text style={[styles.heading, { color: palette.text }]}>Filter & Sort Notes</Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Sort By</Text>
            <View style={styles.chipRow}>
              {NOTE_SORT_OPTIONS.map((opt) => {
                const active = draftSort === opt.value;
                return (
                  <Pressable
                    key={opt.value}
                    onPress={() => setDraftSort(opt.value)}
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
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInputField
              label="Search filter options"
              value={optionSearch}
              onChangeText={setOptionSearch}
              placeholder="Filter folders, tags, tasks, or topics..."
            />

            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Folder</Text>
              {draftFilters.folderId ? (
                <Pressable onPress={() => toggleSingle('folderId', undefined)}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Clear
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredFolders.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No matching folders.</Text>
              ) : (
                filteredFolders.map((folder) => {
                  const active = draftFilters.folderId === folder.id;
                  return (
                    <Pressable
                      key={folder.id}
                      onPress={() => toggleSingle('folderId', folder.id)}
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
              <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>Tag</Text>
              {draftFilters.tagId ? (
                <Pressable onPress={() => toggleSingle('tagId', undefined)}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Clear
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredTags.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No matching tags.</Text>
              ) : (
                filteredTags.map((tag) => {
                  const active = draftFilters.tagId === tag.id;
                  return (
                    <Pressable
                      key={tag.id}
                      onPress={() => toggleSingle('tagId', tag.id)}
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
              {draftFilters.taskId ? (
                <Pressable onPress={() => toggleSingle('taskId', undefined)}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Clear
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredTasks.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No matching tasks.</Text>
              ) : (
                filteredTasks.slice(0, 20).map((task) => {
                  const active = draftFilters.taskId === task.id;
                  return (
                    <Pressable
                      key={task.id}
                      onPress={() => toggleSingle('taskId', task.id)}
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
              {draftFilters.roadmapNodeId ? (
                <Pressable onPress={() => toggleSingle('roadmapNodeId', undefined)}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
                    Clear
                  </Text>
                </Pressable>
              ) : null}
            </View>
            <View style={styles.chipRow}>
              {filteredTopics.length === 0 ? (
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>No matching topics.</Text>
              ) : (
                filteredTopics.slice(0, 20).map((topic) => {
                  const active = draftFilters.roadmapNodeId === topic.id;
                  return (
                    <Pressable
                      key={topic.id}
                      onPress={() => toggleSingle('roadmapNodeId', topic.id)}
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
            <SecondaryButton
              label="Reset All"
              onPress={() => {
                onReset();
                onClose();
              }}
              style={styles.footerBtn}
            />
            <PrimaryButton
              label="Apply"
              onPress={() => {
                onApply(draftFilters, draftSort);
                onClose();
              }}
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
