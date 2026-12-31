import { ApiClientError } from '@pls/api-client';
import type {
  CreateTaskRequest,
  FolderTreeNode,
  RecurrenceFrequency,
  Tag,
  Task,
  TaskPriority,
  TaskStatus,
  UpdateTaskRequest,
} from '@pls/shared-types';
import { createTaskSchema, updateTaskSchema } from '@pls/shared-validation';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  DatePickerField,
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { flattenFolderTree } from '../../../utils/folder-helpers';
import { useCreateTask, useUpdateTask } from '../hooks/useTasks';

const STATUS_OPTIONS: Array<{ value: TaskStatus; label: string }> = [
  { value: 'todo', label: 'To Do' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const PRIORITY_OPTIONS: Array<{ value: TaskPriority; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const RECURRENCE_OPTIONS: Array<{ value: RecurrenceFrequency | 'none'; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom' },
];

export function TaskFormModal({
  visible,
  task,
  folderTree,
  tags,
  defaultFolderId,
  defaultTagId,
  defaultRoadmapNodeId,
  defaultDueDate,
  onClose,
}: {
  visible: boolean;
  task: Task | null;
  folderTree: FolderTreeNode[];
  tags: Tag[];
  defaultFolderId?: string;
  defaultTagId?: string;
  defaultRoadmapNodeId?: string;
  defaultDueDate?: string | null;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [dueDate, setDueDate] = useState<string | null>(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [recurrenceFreq, setRecurrenceFreq] = useState<RecurrenceFrequency | 'none'>('none');
  const [recurrenceInterval, setRecurrenceInterval] = useState('1');
  const [selectedFolderIds, setSelectedFolderIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [apiError, setApiError] = useState<string | null>(null);

  const flatFolders = useMemo(() => flattenFolderTree(folderTree), [folderTree]);

  useEffect(() => {
    if (!visible) return;
    setFieldErrors({});
    setApiError(null);
    if (task) {
      setTitle(task.title);
      setDescription(task.description ?? '');
      setStatus(task.status);
      setPriority(task.priority);
      setStartDate(task.startDate);
      setDueDate(task.dueDate);
      setEstimatedMinutes(
        task.estimatedDurationMinutes !== null ? String(task.estimatedDurationMinutes) : '',
      );
      setRecurrenceFreq(task.recurrence?.frequency ?? 'none');
      setRecurrenceInterval(task.recurrence ? String(task.recurrence.interval) : '1');
      setSelectedFolderIds(task.folderIds);
      setSelectedTagIds(task.tagIds);
    } else {
      setTitle('');
      setDescription('');
      setStatus('todo');
      setPriority('medium');
      setStartDate(null);
      setDueDate(defaultDueDate ?? null);
      setEstimatedMinutes('');
      setRecurrenceFreq('none');
      setRecurrenceInterval('1');
      setSelectedFolderIds(defaultFolderId ? [defaultFolderId] : []);
      setSelectedTagIds(defaultTagId ? [defaultTagId] : []);
    }
  }, [visible, task, defaultFolderId, defaultTagId, defaultDueDate]);

  function toggleId(list: string[], id: string, setter: (next: string[]) => void) {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  const isSubmitting = createTask.isPending || updateTask.isPending;

  async function handleSubmit() {
    if (isSubmitting) return;
    setFieldErrors({});
    setApiError(null);

    const trimmedEst = estimatedMinutes.trim();
    const parsedEst = trimmedEst ? Number(trimmedEst) : null;
    if (trimmedEst && (!Number.isInteger(parsedEst) || (parsedEst ?? 0) < 0)) {
      setFieldErrors({ estimatedDurationMinutes: 'Enter a valid non-negative integer' });
      return;
    }

    const parsedInterval = Number(recurrenceInterval.trim() || '1');
    if (
      recurrenceFreq !== 'none' &&
      (!Number.isInteger(parsedInterval) || parsedInterval < 1 || parsedInterval > 365)
    ) {
      setFieldErrors({ recurrence: 'Interval must be an integer between 1 and 365' });
      return;
    }

    const recurrencePayload =
      recurrenceFreq === 'none'
        ? null
        : {
            frequency: recurrenceFreq,
            interval: parsedInterval,
          };

    if (task) {
      const payload: UpdateTaskRequest = {
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        status,
        priority,
        startDate,
        dueDate,
        estimatedDurationMinutes: parsedEst,
        recurrence: recurrencePayload,
        folderIds: selectedFolderIds,
        tagIds: selectedTagIds,
        ...(defaultRoadmapNodeId ? { roadmapNodeIds: [defaultRoadmapNodeId] } : {}),
      };
      const parsed = updateTaskSchema.safeParse(payload);
      if (!parsed.success) {
        const errs = parsed.error.flatten().fieldErrors;
        setFieldErrors({
          title: errs.title?.[0] ?? '',
          dueDate: errs.dueDate?.[0] ?? '',
          description: errs.description?.[0] ?? '',
        });
        return;
      }
      try {
        await updateTask.mutateAsync({ id: task.id, input: parsed.data });
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to update task');
      }
    } else {
      const payload: CreateTaskRequest = {
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        status,
        priority,
        startDate,
        dueDate,
        estimatedDurationMinutes: parsedEst,
        recurrence: recurrencePayload,
        folderIds: selectedFolderIds,
        tagIds: selectedTagIds,
        ...(defaultRoadmapNodeId ? { roadmapNodeIds: [defaultRoadmapNodeId] } : {}),
      };
      const parsed = createTaskSchema.safeParse(payload);
      if (!parsed.success) {
        const errs = parsed.error.flatten().fieldErrors;
        setFieldErrors({
          title: errs.title?.[0] ?? '',
          dueDate: errs.dueDate?.[0] ?? '',
          description: errs.description?.[0] ?? '',
        });
        return;
      }
      try {
        await createTask.mutateAsync(parsed.data);
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to create task');
      }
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
            <Text style={[styles.heading, { color: palette.text }]}>
              {task ? 'Edit Task' : 'New Task'}
            </Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {apiError ? <ErrorMessage message={apiError} /> : null}

            <TextInputField
              label="Title"
              value={title}
              onChangeText={setTitle}
              placeholder="What do you want to learn or complete?"
              error={fieldErrors.title}
            />

            <TextInputField
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Optional notes or details"
              multiline
              numberOfLines={3}
              error={fieldErrors.description}
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Status</Text>
              <View style={styles.chips}>
                {STATUS_OPTIONS.map((opt) => {
                  const active = status === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setStatus(opt.value)}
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

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Priority</Text>
              <View style={styles.chips}>
                {PRIORITY_OPTIONS.map((opt) => {
                  const active = priority === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setPriority(opt.value)}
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

            <DatePickerField label="Start Date" valueIso={startDate} onChangeIso={setStartDate} />
            <DatePickerField
              label="Due Date"
              valueIso={dueDate}
              onChangeIso={setDueDate}
              error={fieldErrors.dueDate}
            />

            <TextInputField
              label="Estimated Duration (minutes)"
              value={estimatedMinutes}
              onChangeText={setEstimatedMinutes}
              placeholder="e.g. 45"
              keyboardType="number-pad"
              error={fieldErrors.estimatedDurationMinutes}
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Recurrence</Text>
              <View style={styles.chips}>
                {RECURRENCE_OPTIONS.map((opt) => {
                  const active = recurrenceFreq === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setRecurrenceFreq(opt.value)}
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
              {recurrenceFreq !== 'none' ? (
                <TextInputField
                  label="Repeat Every (interval)"
                  value={recurrenceInterval}
                  onChangeText={setRecurrenceInterval}
                  keyboardType="number-pad"
                  error={fieldErrors.recurrence}
                />
              ) : null}
            </View>

            {flatFolders.length > 0 ? (
              <View style={styles.group}>
                <Text style={[styles.label, { color: palette.text }]}>Folders</Text>
                <View style={styles.chips}>
                  {flatFolders.map(({ folder, depth }) => {
                    const active = selectedFolderIds.includes(folder.id);
                    return (
                      <Pressable
                        key={folder.id}
                        onPress={() =>
                          toggleId(selectedFolderIds, folder.id, setSelectedFolderIds)
                        }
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
                          {depth > 0 ? `${'› '.repeat(Math.min(depth, 3))}` : ''}
                          {folder.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {tags.length > 0 ? (
              <View style={styles.group}>
                <Text style={[styles.label, { color: palette.text }]}>Tags</Text>
                <View style={styles.chips}>
                  {tags.map((tag) => {
                    const active = selectedTagIds.includes(tag.id);
                    return (
                      <Pressable
                        key={tag.id}
                        onPress={() => toggleId(selectedTagIds, tag.id, setSelectedTagIds)}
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
                          #{tag.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : null}
          </ScrollView>

          <PrimaryButton
            label={task ? 'Save Changes' : 'Create Task'}
            onPress={() => void handleSubmit()}
            loading={isSubmitting}
            disabled={isSubmitting}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.6)',
    justifyContent: 'flex-end',
  },
  modal: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    padding: 20,
    maxHeight: '90%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: { fontSize: 18, fontWeight: '700' },
  closeBtn: { height: 34, paddingHorizontal: 12 },
  scroll: { gap: 14, paddingBottom: 12 },
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
});
