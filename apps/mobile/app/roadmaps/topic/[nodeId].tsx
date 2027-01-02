import { Ionicons } from '@expo/vector-icons';
import type { RoadmapNodeStatus } from '@pls/shared-types';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  PriorityBadge,
  ScreenContainer,
  SecondaryButton,
} from '../../../src/components/ui';
import { useFolderTree } from '../../../src/features/folders/hooks/useFolders';
import { useNotesList } from '../../../src/features/notes/hooks/useNotes';
import { useRevisionNotificationSync } from '../../../src/features/notifications/useRevisionNotificationSync';
import { useSyncStore } from '../../../src/features/offline/store/sync-store';
import { ScheduleTopicRevisionModal } from '../../../src/features/revisions/components/ScheduleTopicRevisionModal';
import { useRevisionsList } from '../../../src/features/revisions/hooks/useRevisions';
import {
  getRevisionTimingState,
  getRevisionTotalSteps,
  hasActiveTopicRevision,
} from '../../../src/features/revisions/utils/revision-helpers';
import {
  useLinkTaskToNode,
  useRoadmapNodesTree,
  useRoadmapNodeTasks,
  useUnlinkTaskFromNode,
  useUpdateRoadmapNode,
} from '../../../src/features/roadmaps/hooks/useRoadmaps';
import { useTagsList } from '../../../src/features/tags/hooks/useTags';
import { TaskFormModal } from '../../../src/features/tasks/components/TaskFormModal';
import { useTasksList } from '../../../src/features/tasks/hooks/useTasks';
import { useAuthStore } from '../../../src/store/auth';
import { useMobileTheme } from '../../../src/theme/colors';
import { resolveSafeTimeZone } from '../../../src/utils/calendar-dates';
import { formatDueDate } from '../../../src/utils/date-boundaries';
import {
  calculateNodeSubtreeProgress,
  flattenRoadmapTree,
  getNodeAncestors,
} from '../../../src/utils/roadmap-helpers';

const STATUS_OPTIONS: Array<{ value: RoadmapNodeStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'skipped', label: 'Skipped' },
];

export default function TopicDetailScreen() {
  const { nodeId = '', roadmapId = '' } = useLocalSearchParams<{
    nodeId: string;
    roadmapId: string;
  }>();
  const router = useRouter();
  const { palette } = useMobileTheme();
  const user = useAuthStore((s) => s.user);
  const timeZone = resolveSafeTimeZone(user?.preferences.timezone);
  const isOnline = useSyncStore((s) => s.isOnline);

  const treeQuery = useRoadmapNodesTree(roadmapId);
  const nodeTasksQuery = useRoadmapNodeTasks(nodeId);
  const nodeNotesQuery = useNotesList({ roadmapNodeId: nodeId, limit: 20 });
  const topicRevisionsQuery = useRevisionsList(
    {
      roadmapNodeId: nodeId,
      page: 1,
      limit: 20,
      sortBy: 'scheduledDate',
      sortOrder: 'asc',
    },
    { enabled: nodeId.length > 0 },
  );
  useRevisionNotificationSync(topicRevisionsQuery.data?.items);
  const allTasksQuery = useTasksList({ page: 1, limit: 50, sortBy: 'createdAt', sortOrder: 'desc' });
  const folderTreeQuery = useFolderTree();
  const tagsQuery = useTagsList();

  const updateNode = useUpdateRoadmapNode(roadmapId);
  const linkTask = useLinkTaskToNode();
  const unlinkTask = useUnlinkTaskFromNode();

  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [revisionBanner, setRevisionBanner] = useState<string | null>(null);

  const tree = useMemo(() => treeQuery.data ?? [], [treeQuery.data]);
  const node = useMemo(
    () => flattenRoadmapTree(tree).find(({ node: n }) => n.id === nodeId)?.node ?? null,
    [tree, nodeId],
  );
  const ancestors = useMemo(
    () => (node ? getNodeAncestors(tree, node.id) : []),
    [tree, node],
  );
  const stats = useMemo(
    () => (node ? calculateNodeSubtreeProgress(node) : null),
    [node],
  );

  const topicRevisions = useMemo(
    () => topicRevisionsQuery.data?.items ?? [],
    [topicRevisionsQuery.data],
  );
  const hasActiveRevision = useMemo(
    () => hasActiveTopicRevision(topicRevisions, nodeId),
    [topicRevisions, nodeId],
  );

  const linkedTasks = useMemo(() => nodeTasksQuery.data ?? [], [nodeTasksQuery.data]);
  const availableTasks = useMemo(() => {
    const linkedSet = new Set(linkedTasks.map((t) => t.id));
    return (allTasksQuery.data?.items ?? []).filter((t) => !linkedSet.has(t.id));
  }, [allTasksQuery.data, linkedTasks]);

  if (treeQuery.isLoading) {
    return (
      <ScreenContainer>
        <LoadingIndicator label="Loading topic..." />
      </ScreenContainer>
    );
  }

  if (treeQuery.isError || !node) {
    return (
      <ScreenContainer>
        <AppHeader title="Topic Detail" onBack={() => router.back()} />
        <ErrorMessage
          message="Unable to load topic details."
          onRetry={() => void treeQuery.refetch()}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title={node.title}
        subtitle={ancestors.map((a) => a.title).join(' › ')}
        onBack={() => router.back()}
      />

      <View style={styles.body}>
        <Card>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Status & Progress</Text>
          {stats ? (
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>
              Subtree progress: {stats.completed}/{stats.total} ({stats.percentage}%)
            </Text>
          ) : null}
          <View style={styles.chips}>
            {STATUS_OPTIONS.map((opt) => {
              const active = node.status === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() =>
                    void updateNode.mutateAsync({
                      nodeId: node.id,
                      input: { status: opt.value },
                    })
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
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {node.description ? (
            <Text style={{ color: palette.textMuted, fontSize: 13, lineHeight: 19 }}>
              {node.description}
            </Text>
          ) : null}
        </Card>

        {/* Revisions */}
        <Card>
          <View style={styles.cardHeader}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Revisions ({topicRevisions.length})
            </Text>
            <PrimaryButton
              label={hasActiveRevision ? 'Scheduled' : 'Schedule Revision'}
              onPress={() => {
                setRevisionBanner(null);
                setScheduleModalOpen(true);
              }}
              style={styles.smallBtn}
            />
          </View>

          {revisionBanner ? (
            <View
              style={[
                styles.successBanner,
                { borderColor: palette.primary, backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600', flex: 1 }}>
                {revisionBanner}
              </Text>
              <Pressable onPress={() => router.push('/revisions' as Href)}>
                <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                  View
                </Text>
              </Pressable>
            </View>
          ) : null}

          {topicRevisionsQuery.isLoading ? (
            <LoadingIndicator label="Loading revisions..." />
          ) : topicRevisionsQuery.isError ? (
            <ErrorMessage
              message="Unable to load topic revisions."
              onRetry={() => void topicRevisionsQuery.refetch()}
            />
          ) : topicRevisions.length === 0 ? (
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>
              No revisions scheduled for this topic yet.
            </Text>
          ) : (
            <View style={styles.list}>
              {topicRevisions.map((rev) => {
                const timing = getRevisionTimingState(rev, timeZone);
                const timingLabel =
                  timing === 'overdue'
                    ? 'Overdue'
                    : timing === 'due'
                      ? 'Due Today'
                      : timing === 'upcoming'
                        ? 'Upcoming'
                        : timing === 'completed'
                          ? 'Completed'
                          : 'Cancelled';
                const timingColor =
                  timing === 'overdue'
                    ? palette.danger
                    : timing === 'due'
                      ? palette.primary
                      : palette.textMuted;

                return (
                  <Pressable
                    key={rev.id}
                    onPress={() => router.push('/revisions' as Href)}
                    style={[
                      styles.linkRow,
                      { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <View style={styles.revisionInfo}>
                      <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
                        {rev.sourceTitle}
                      </Text>
                      <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                        Rev {rev.revisionNumber}/{getRevisionTotalSteps(rev)} ·{' '}
                        {formatDueDate(rev.scheduledDate, timeZone)}
                      </Text>
                    </View>
                    <View style={styles.revisionBadges}>
                      {rev.taskPriority ? <PriorityBadge priority={rev.taskPriority} /> : null}
                      <Text style={{ color: timingColor, fontSize: 11, fontWeight: '700' }}>
                        {timingLabel}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </Card>

        {/* Linked Tasks */}
        <Card>
          <View style={styles.cardHeader}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Linked Tasks ({linkedTasks.length})
            </Text>
            <PrimaryButton
              label="+ New Task"
              onPress={() => setTaskModalOpen(true)}
              style={styles.smallBtn}
            />
          </View>

          {linkedTasks.length === 0 ? (
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>
              No tasks linked to this topic yet.
            </Text>
          ) : (
            <View style={styles.list}>
              {linkedTasks.map((task) => (
                <View
                  key={task.id}
                  style={[
                    styles.linkRow,
                    { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/tasks/[id]', params: { id: task.id } })
                    }
                    style={styles.linkTap}
                  >
                    <Text style={{ color: palette.text, fontSize: 14, fontWeight: '500' }}>
                      {task.title}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityLabel={`Unlink ${task.title}`}
                    onPress={() =>
                      void unlinkTask.mutateAsync({ taskId: task.id, nodeId: node.id })
                    }
                    style={styles.unlinkBtn}
                  >
                    <Ionicons name="close-circle-outline" size={18} color={palette.danger} />
                  </Pressable>
                </View>
              ))}
            </View>
          )}

          {availableTasks.length > 0 ? (
            <View style={styles.linkSection}>
              <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '600' }}>
                Tap to link existing task:
              </Text>
              <View style={styles.chips}>
                {availableTasks.slice(0, 6).map((t) => (
                  <Pressable
                    key={t.id}
                    onPress={() => void linkTask.mutateAsync({ taskId: t.id, nodeId: node.id })}
                    style={[
                      styles.chip,
                      { borderColor: palette.border, backgroundColor: palette.surface },
                    ]}
                  >
                    <Text style={{ color: palette.text, fontSize: 12 }}>+ {t.title}</Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}
        </Card>

        {/* Linked Notes */}
        <Card>
          <View style={styles.cardHeader}>
            <Text style={[styles.sectionTitle, { color: palette.text }]}>
              Notes ({nodeNotesQuery.data?.items.length ?? 0})
            </Text>
            <SecondaryButton
              label="Open Notes"
              onPress={() => router.push(`/notes?roadmapNodeId=${node.id}` as Href)}
              style={styles.smallBtn}
            />
          </View>
          {(nodeNotesQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              icon="document-text-outline"
              title="No notes linked"
              description="Open Notes to create a Markdown note linked to this topic."
            />
          ) : (
            <View style={styles.list}>
              {nodeNotesQuery.data?.items.map((n) => (
                <Pressable
                  key={n.id}
                  onPress={() => router.push(`/notes/${n.id}` as Href)}
                  style={[
                    styles.linkRow,
                    { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: '500' }}>
                    {n.title}
                  </Text>
                  <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                </Pressable>
              ))}
            </View>
          )}
        </Card>
      </View>

      <TaskFormModal
        visible={taskModalOpen}
        task={null}
        folderTree={folderTreeQuery.data ?? []}
        tags={tagsQuery.data ?? []}
        defaultRoadmapNodeId={node.id}
        onClose={() => setTaskModalOpen(false)}
      />

      <ScheduleTopicRevisionModal
        visible={scheduleModalOpen}
        roadmapNodeId={node.id}
        topicTitle={node.title}
        hasActiveRevision={hasActiveRevision}
        isOnline={isOnline}
        onScheduled={() => setRevisionBanner('Revision scheduled for this topic.')}
        onClose={() => setScheduleModalOpen(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 28 },
  sectionTitle: { fontSize: 15, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  smallBtn: { height: 34, paddingHorizontal: 12 },
  list: { gap: 8 },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  linkTap: { flex: 1 },
  unlinkBtn: { paddingLeft: 8 },
  linkSection: { gap: 6, marginTop: 4 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  revisionInfo: { flex: 1, gap: 2, paddingRight: 8 },
  revisionBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
