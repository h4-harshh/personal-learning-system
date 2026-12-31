import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  ConfirmationDialog,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  PriorityBadge,
  ScreenContainer,
  SecondaryButton,
  StatusBadge,
} from '../../src/components/ui';
import { useFoldersList, useFolderTree } from '../../src/features/folders/hooks/useFolders';
import { useCreateRevisionSchedule } from '../../src/features/revisions/hooks/useRevisions';
import { useTagsList } from '../../src/features/tags/hooks/useTags';
import { TaskFormModal } from '../../src/features/tasks/components/TaskFormModal';
import {
  useDeleteTask,
  useTaskDetail,
  useUpdateTask,
} from '../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../src/store/auth';
import { useMobileTheme } from '../../src/theme/colors';
import { formatDueDate } from '../../src/utils/date-boundaries';

export default function TaskDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const { palette } = useMobileTheme();
  const timeZone = user?.preferences.timezone || 'UTC';

  const taskQuery = useTaskDetail(id);
  const foldersQuery = useFoldersList();
  const folderTreeQuery = useFolderTree();
  const tagsQuery = useTagsList();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const createRevisionSchedule = useCreateRevisionSchedule();

  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const folderMap = useMemo(
    () => new Map((foldersQuery.data ?? []).map((f) => [f.id, f])),
    [foldersQuery.data],
  );
  const tagMap = useMemo(
    () => new Map((tagsQuery.data ?? []).map((t) => [t.id, t])),
    [tagsQuery.data],
  );

  if (taskQuery.isLoading) {
    return (
      <ScreenContainer>
        <LoadingIndicator label="Loading task..." />
      </ScreenContainer>
    );
  }

  if (taskQuery.isError || !taskQuery.data) {
    return (
      <ScreenContainer>
        <AppHeader title="Task Detail" onBack={() => router.back()} />
        <ErrorMessage
          message="Unable to load task details."
          onRetry={() => void taskQuery.refetch()}
        />
      </ScreenContainer>
    );
  }

  const task = taskQuery.data;
  const isCompleted = task.status === 'completed';

  async function handleConfirmDelete() {
    await deleteTask.mutateAsync(task.id);
    setDeleteOpen(false);
    router.back();
  }

  return (
    <ScreenContainer scrollable>
      <AppHeader title="Task Detail" onBack={() => router.back()} />

      <View style={styles.body}>
        <Card>
          <Text style={[styles.title, { color: palette.text }]}>{task.title}</Text>
          <View style={styles.badges}>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
          </View>
          {task.description ? (
            <Text style={[styles.description, { color: palette.textMuted }]}>
              {task.description}
            </Text>
          ) : null}
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Schedule & Time</Text>
          <View style={styles.row}>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>Start Date</Text>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '500' }}>
              {task.startDate ? formatDueDate(task.startDate, timeZone) : 'Not set'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>Due Date</Text>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '500' }}>
              {task.dueDate ? formatDueDate(task.dueDate, timeZone) : 'Not set'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>Estimated Duration</Text>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '500' }}>
              {task.estimatedDurationMinutes !== null
                ? `${task.estimatedDurationMinutes} min`
                : 'Not set'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>Recurrence</Text>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '500' }}>
              {task.recurrence
                ? `Every ${task.recurrence.interval} (${task.recurrence.frequency})`
                : 'None'}
            </Text>
          </View>
        </Card>

        <Card>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Organization</Text>
          <View style={styles.row}>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>Folders</Text>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '500' }}>
              {task.folderIds.length > 0
                ? task.folderIds
                    .map((fid) => folderMap.get(fid)?.name ?? fid)
                    .join(', ')
                : 'None'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>Tags</Text>
            <Text style={{ color: palette.text, fontSize: 13, fontWeight: '500' }}>
              {task.tagIds.length > 0
                ? task.tagIds.map((tid) => `#${tagMap.get(tid)?.name ?? tid}`).join(', ')
                : 'None'}
            </Text>
          </View>
        </Card>

        <View style={styles.actions}>
          <PrimaryButton
            label={isCompleted ? 'Reopen Task' : 'Mark Complete'}
            onPress={() =>
              void updateTask.mutateAsync({
                id: task.id,
                input: { status: isCompleted ? 'todo' : 'completed' },
              })
            }
            loading={updateTask.isPending}
          />
          <SecondaryButton label="Edit Task" onPress={() => setEditOpen(true)} />
          <SecondaryButton
            label="Task Notes"
            onPress={() => router.push(`/notes?taskId=${task.id}` as Href)}
          />
          <SecondaryButton
            label="Schedule Revision"
            loading={createRevisionSchedule.isPending}
            onPress={() =>
              void createRevisionSchedule
                .mutateAsync({ taskId: task.id })
                .then(() => router.push('/revisions' as Href))
            }
          />
          <PrimaryButton
            label="Delete Task"
            danger
            onPress={() => setDeleteOpen(true)}
          />
        </View>
      </View>

      <TaskFormModal
        visible={editOpen}
        task={task}
        folderTree={folderTreeQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        onClose={() => setEditOpen(false)}
      />

      <ConfirmationDialog
        visible={deleteOpen}
        title="Delete Task"
        description={`Are you sure you want to delete "${task.title}"?`}
        confirmLabel="Delete"
        loading={deleteTask.isPending}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 24 },
  title: { fontSize: 20, fontWeight: '700', lineHeight: 26 },
  badges: { flexDirection: 'row', gap: 8 },
  description: { fontSize: 14, lineHeight: 20 },
  sectionTitle: { fontSize: 15, fontWeight: '600' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  actions: { gap: 10, marginTop: 4 },
});
