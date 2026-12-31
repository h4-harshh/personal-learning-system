import type { Folder, Tag, TaskPriority, TaskStatus } from '@pls/shared-types';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { PrimaryButton, SecondaryButton } from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';

export type TaskSortBy = 'createdAt' | 'dueDate' | 'priority' | 'title';

export interface TaskFilterState {
  status: TaskStatus | '';
  priority: TaskPriority | '';
  folderId: string;
  tagId: string;
  sortBy: TaskSortBy;
  sortOrder: 'asc' | 'desc';
}

function OptionChips<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (next: T) => void;
}) {
  const { palette } = useMobileTheme();
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionLabel, { color: palette.textMuted }]}>{label}</Text>
      <View style={styles.chipGrid}>
        {options.map((opt) => {
          const active = value === opt.value;
          return (
            <Pressable
              key={opt.value || 'all'}
              onPress={() => onChange(opt.value)}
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
                  fontWeight: '600',
                  color: active ? palette.primaryText : palette.text,
                }}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function FilterBottomSheet({
  visible,
  filters,
  folders,
  tags,
  onChange,
  onReset,
  onClose,
}: {
  visible: boolean;
  filters: TaskFilterState;
  folders: Folder[];
  tags: Tag[];
  onChange: (next: TaskFilterState) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: palette.text }]}>Filter & Sort</Text>
            <SecondaryButton label="Reset" onPress={onReset} style={styles.resetBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll}>
            <OptionChips
              label="Status"
              value={filters.status}
              onChange={(status) => onChange({ ...filters, status })}
              options={[
                { value: '', label: 'All' },
                { value: 'todo', label: 'To Do' },
                { value: 'in_progress', label: 'In Progress' },
                { value: 'completed', label: 'Completed' },
                { value: 'cancelled', label: 'Cancelled' },
              ]}
            />

            <OptionChips
              label="Priority"
              value={filters.priority}
              onChange={(priority) => onChange({ ...filters, priority })}
              options={[
                { value: '', label: 'All' },
                { value: 'urgent', label: 'Urgent' },
                { value: 'high', label: 'High' },
                { value: 'medium', label: 'Medium' },
                { value: 'low', label: 'Low' },
              ]}
            />

            {folders.length > 0 ? (
              <OptionChips
                label="Folder"
                value={filters.folderId}
                onChange={(folderId) => onChange({ ...filters, folderId })}
                options={[
                  { value: '', label: 'All folders' },
                  ...folders.map((f) => ({ value: f.id, label: f.name })),
                ]}
              />
            ) : null}

            {tags.length > 0 ? (
              <OptionChips
                label="Tag"
                value={filters.tagId}
                onChange={(tagId) => onChange({ ...filters, tagId })}
                options={[
                  { value: '', label: 'All tags' },
                  ...tags.map((t) => ({ value: t.id, label: `#${t.name}` })),
                ]}
              />
            ) : null}

            <OptionChips
              label="Sort By"
              value={filters.sortBy}
              onChange={(sortBy) => onChange({ ...filters, sortBy })}
              options={[
                { value: 'createdAt', label: 'Created' },
                { value: 'dueDate', label: 'Due Date' },
                { value: 'priority', label: 'Priority' },
                { value: 'title', label: 'Title' },
              ]}
            />

            <OptionChips
              label="Order"
              value={filters.sortOrder}
              onChange={(sortOrder) => onChange({ ...filters, sortOrder })}
              options={[
                { value: 'desc', label: 'Descending' },
                { value: 'asc', label: 'Ascending' },
              ]}
            />
          </ScrollView>

          <PrimaryButton label="Done" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    padding: 20,
    maxHeight: '82%',
    gap: 14,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '700',
  },
  resetBtn: {
    height: 34,
    paddingHorizontal: 12,
  },
  scroll: {
    gap: 16,
    paddingBottom: 8,
  },
  section: {
    gap: 8,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
});
