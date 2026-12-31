import { Ionicons } from '@expo/vector-icons';
import type { RoadmapNodeTree } from '@pls/shared-types';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  ConfirmationDialog,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  ScreenContainer,
} from '../../src/components/ui';
import { RoadmapNodeFormModal } from '../../src/features/roadmaps/components/RoadmapNodeFormModal';
import {
  useDeleteRoadmapNode,
  useMoveRoadmapNode,
  useRoadmapDetail,
  useRoadmapNodesTree,
  useUpdateRoadmapNode,
} from '../../src/features/roadmaps/hooks/useRoadmaps';
import { useMobileTheme } from '../../src/theme/colors';
import {
  calculateNodeSubtreeProgress,
  calculateRoadmapProgress,
  findSiblings,
} from '../../src/utils/roadmap-helpers';

function NodeRow({
  node,
  depth,
  siblingIndex,
  siblingsCount,
  expandedIds,
  onToggleExpand,
  onToggleComplete,
  onOpenTopic,
  onMoveUp,
  onMoveDown,
  onAddChild,
  onEdit,
  onDelete,
}: {
  node: RoadmapNodeTree;
  depth: number;
  siblingIndex: number;
  siblingsCount: number;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  onToggleComplete: (node: RoadmapNodeTree) => void;
  onOpenTopic: (nodeId: string) => void;
  onMoveUp: (node: RoadmapNodeTree) => void;
  onMoveDown: (node: RoadmapNodeTree) => void;
  onAddChild: (parentId: string) => void;
  onEdit: (node: RoadmapNodeTree) => void;
  onDelete: (node: RoadmapNodeTree) => void;
}) {
  const { palette } = useMobileTheme();
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);
  const isCompleted = node.status === 'completed';

  return (
    <View style={styles.nodeBranch}>
      <View
        style={[
          styles.topicRow,
          {
            marginLeft: Math.min(depth, 3) * 14,
            borderColor: palette.border,
            backgroundColor: palette.surface,
          },
        ]}
      >
        <View style={styles.topicLeft}>
          {hasChildren ? (
            <Pressable
              onPress={() => onToggleExpand(node.id)}
              accessibilityLabel={isExpanded ? `Collapse ${node.title}` : `Expand ${node.title}`}
              style={styles.iconBtn}
            >
              <Ionicons
                name={isExpanded ? 'chevron-down' : 'chevron-forward'}
                size={16}
                color={palette.textMuted}
              />
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: isCompleted }}
            onPress={() => onToggleComplete(node)}
            style={[
              styles.checkbox,
              {
                borderColor: isCompleted ? '#10b981' : palette.border,
                backgroundColor: isCompleted ? '#10b981' : 'transparent',
              },
            ]}
          >
            {isCompleted ? <Ionicons name="checkmark" size={13} color="#ffffff" /> : null}
          </Pressable>

          <Pressable onPress={() => onOpenTopic(node.id)} style={styles.titleTap}>
            <Text
              style={[
                styles.topicTitle,
                {
                  color: isCompleted ? palette.textMuted : palette.text,
                  textDecorationLine: isCompleted ? 'line-through' : 'none',
                },
              ]}
              numberOfLines={2}
            >
              {node.title}
            </Text>
          </Pressable>
        </View>

        <View style={styles.rowActions}>
          <Pressable
            disabled={siblingIndex <= 0}
            onPress={() => onMoveUp(node)}
            style={[styles.iconBtn, siblingIndex <= 0 ? styles.disabledBtn : undefined]}
          >
            <Ionicons name="arrow-up" size={15} color={palette.textMuted} />
          </Pressable>
          <Pressable
            disabled={siblingIndex >= siblingsCount - 1}
            onPress={() => onMoveDown(node)}
            style={[
              styles.iconBtn,
              siblingIndex >= siblingsCount - 1 ? styles.disabledBtn : undefined,
            ]}
          >
            <Ionicons name="arrow-down" size={15} color={palette.textMuted} />
          </Pressable>
          <Pressable onPress={() => onAddChild(node.id)} style={styles.iconBtn}>
            <Ionicons name="add" size={17} color={palette.textMuted} />
          </Pressable>
          <Pressable onPress={() => onEdit(node)} style={styles.iconBtn}>
            <Ionicons name="pencil-outline" size={15} color={palette.textMuted} />
          </Pressable>
          <Pressable onPress={() => onDelete(node)} style={styles.iconBtn}>
            <Ionicons name="trash-outline" size={15} color={palette.danger} />
          </Pressable>
        </View>
      </View>

      {hasChildren && isExpanded
        ? node.children.map((child, idx) => (
            <NodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              siblingIndex={idx}
              siblingsCount={node.children.length}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onToggleComplete={onToggleComplete}
              onOpenTopic={onOpenTopic}
              onMoveUp={onMoveUp}
              onMoveDown={onMoveDown}
              onAddChild={onAddChild}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))
        : null}
    </View>
  );
}

export default function RoadmapDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { palette } = useMobileTheme();

  const roadmapQuery = useRoadmapDetail(id);
  const nodesQuery = useRoadmapNodesTree(id);
  const updateNode = useUpdateRoadmapNode(id);
  const moveNode = useMoveRoadmapNode(id);
  const deleteNode = useDeleteRoadmapNode(id);

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [nodeModalOpen, setNodeModalOpen] = useState(false);
  const [editingNode, setEditingNode] = useState<RoadmapNodeTree | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);
  const [deletingNode, setDeletingNode] = useState<RoadmapNodeTree | null>(null);

  const tree = useMemo(() => nodesQuery.data ?? [], [nodesQuery.data]);
  const progress = useMemo(() => calculateRoadmapProgress(tree), [tree]);

  const expandedIds = useMemo(() => {
    const next = new Set<string>();
    const visit = (nodes: RoadmapNodeTree[]) => {
      for (const n of nodes) {
        if (!collapsedIds.has(n.id)) next.add(n.id);
        visit(n.children);
      }
    };
    visit(tree);
    return next;
  }, [tree, collapsedIds]);

  function toggleExpand(nodeId: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  }

  async function handleMoveSibling(node: RoadmapNodeTree, delta: -1 | 1) {
    const siblings = findSiblings(tree, node.parentId);
    const idx = siblings.findIndex((s) => s.id === node.id);
    const targetIdx = idx + delta;
    if (idx < 0 || targetIdx < 0 || targetIdx >= siblings.length) return;
    const swapTarget = siblings[targetIdx]!;
    await moveNode.mutateAsync({
      nodeId: node.id,
      input: { parentId: node.parentId, position: targetIdx },
    });
    await moveNode.mutateAsync({
      nodeId: swapTarget.id,
      input: { parentId: swapTarget.parentId, position: idx },
    });
  }

  if (roadmapQuery.isLoading || nodesQuery.isLoading) {
    return (
      <ScreenContainer>
        <LoadingIndicator label="Loading roadmap..." />
      </ScreenContainer>
    );
  }

  if (roadmapQuery.isError || !roadmapQuery.data) {
    return (
      <ScreenContainer>
        <AppHeader title="Roadmap" onBack={() => router.back()} />
        <ErrorMessage
          message="Unable to load roadmap."
          onRetry={() => {
            void roadmapQuery.refetch();
            void nodesQuery.refetch();
          }}
        />
      </ScreenContainer>
    );
  }

  const roadmap = roadmapQuery.data;

  return (
    <ScreenContainer>
      <AppHeader
        title={roadmap.title}
        subtitle={`${progress.completed} of ${progress.total} topics (${progress.percentage}%)`}
        onBack={() => router.back()}
        rightAction={
          <PrimaryButton
            label="+ Topic"
            onPress={() => {
              setEditingNode(null);
              setDefaultParentId(null);
              setNodeModalOpen(true);
            }}
            style={styles.addBtn}
          />
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={nodesQuery.isRefetching}
            onRefresh={() => {
              void roadmapQuery.refetch();
              void nodesQuery.refetch();
            }}
          />
        }
      >
        <Card>
          <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
            <View
              style={[
                styles.progressFill,
                { backgroundColor: palette.primary, width: `${progress.percentage}%` },
              ]}
            />
          </View>
          {roadmap.description ? (
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>{roadmap.description}</Text>
          ) : null}
        </Card>

        {tree.length === 0 ? (
          <EmptyState
            icon="map-outline"
            title="No sections or topics yet"
            description="Tap + Topic to start organizing this roadmap."
          />
        ) : (
          tree.map((section, idx) => {
            const sectionExpanded = expandedIds.has(section.id);
            const sectionStats = calculateNodeSubtreeProgress(section);
            return (
              <Card key={section.id} style={styles.sectionCard}>
                <View style={styles.sectionHeader}>
                  <Pressable
                    onPress={() => router.push(`/roadmaps/topic/${section.id}?roadmapId=${id}` as Href)}
                    style={styles.sectionTitleWrap}
                  >
                    <Text style={[styles.sectionTitle, { color: palette.text }]} numberOfLines={2}>
                      {section.title}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                      {sectionStats.completed}/{sectionStats.total} ({sectionStats.percentage}%)
                    </Text>
                  </Pressable>

                  <View style={styles.rowActions}>
                    <Pressable
                      disabled={idx <= 0}
                      onPress={() => void handleMoveSibling(section, -1)}
                      style={[styles.iconBtn, idx <= 0 ? styles.disabledBtn : undefined]}
                    >
                      <Ionicons name="arrow-up" size={15} color={palette.textMuted} />
                    </Pressable>
                    <Pressable
                      disabled={idx >= tree.length - 1}
                      onPress={() => void handleMoveSibling(section, 1)}
                      style={[
                        styles.iconBtn,
                        idx >= tree.length - 1 ? styles.disabledBtn : undefined,
                      ]}
                    >
                      <Ionicons name="arrow-down" size={15} color={palette.textMuted} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setEditingNode(null);
                        setDefaultParentId(section.id);
                        setNodeModalOpen(true);
                      }}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="add" size={18} color={palette.textMuted} />
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        setEditingNode(section);
                        setDefaultParentId(null);
                        setNodeModalOpen(true);
                      }}
                      style={styles.iconBtn}
                    >
                      <Ionicons name="pencil-outline" size={15} color={palette.textMuted} />
                    </Pressable>
                    <Pressable onPress={() => setDeletingNode(section)} style={styles.iconBtn}>
                      <Ionicons name="trash-outline" size={15} color={palette.danger} />
                    </Pressable>
                    <Pressable
                      onPress={() => toggleExpand(section.id)}
                      accessibilityLabel={
                        sectionExpanded ? `Collapse ${section.title}` : `Expand ${section.title}`
                      }
                      style={styles.iconBtn}
                    >
                      <Ionicons
                        name={sectionExpanded ? 'chevron-down' : 'chevron-forward'}
                        size={18}
                        color={palette.text}
                      />
                    </Pressable>
                  </View>
                </View>

                {sectionExpanded ? (
                  section.children.length === 0 ? (
                    <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                      No topics in this section yet.
                    </Text>
                  ) : (
                    <View style={styles.childrenList}>
                      {section.children.map((child, childIdx) => (
                        <NodeRow
                          key={child.id}
                          node={child}
                          depth={0}
                          siblingIndex={childIdx}
                          siblingsCount={section.children.length}
                          expandedIds={expandedIds}
                          onToggleExpand={toggleExpand}
                          onToggleComplete={(n) =>
                            void updateNode.mutateAsync({
                              nodeId: n.id,
                              input: {
                                status: n.status === 'completed' ? 'not_started' : 'completed',
                              },
                            })
                          }
                          onOpenTopic={(nodeId) =>
                            router.push(`/roadmaps/topic/${nodeId}?roadmapId=${id}` as Href)
                          }
                          onMoveUp={(n) => void handleMoveSibling(n, -1)}
                          onMoveDown={(n) => void handleMoveSibling(n, 1)}
                          onAddChild={(parentId) => {
                            setEditingNode(null);
                            setDefaultParentId(parentId);
                            setNodeModalOpen(true);
                          }}
                          onEdit={(n) => {
                            setEditingNode(n);
                            setDefaultParentId(null);
                            setNodeModalOpen(true);
                          }}
                          onDelete={(n) => setDeletingNode(n)}
                        />
                      ))}
                    </View>
                  )
                ) : null}
              </Card>
            );
          })
        )}
      </ScrollView>

      <RoadmapNodeFormModal
        visible={nodeModalOpen}
        roadmapId={id}
        node={editingNode}
        tree={tree}
        defaultParentId={defaultParentId}
        onClose={() => setNodeModalOpen(false)}
      />

      <ConfirmationDialog
        visible={Boolean(deletingNode)}
        title="Delete Topic"
        description={`Delete "${deletingNode?.title}" and its nested subtopics?`}
        confirmLabel="Delete"
        loading={deleteNode.isPending}
        onCancel={() => setDeletingNode(null)}
        onConfirm={() => {
          if (!deletingNode) return;
          void deleteNode.mutateAsync(deletingNode.id).then(() => setDeletingNode(null));
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  addBtn: { height: 38, paddingHorizontal: 12 },
  scroll: { gap: 12, paddingBottom: 28 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  sectionCard: { gap: 10 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitleWrap: { flex: 1, gap: 2 },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  childrenList: { gap: 8, marginTop: 4 },
  nodeBranch: { gap: 6 },
  topicRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  topicLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleTap: { flex: 1 },
  topicTitle: { fontSize: 14, fontWeight: '500' },
  rowActions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  iconBtn: { padding: 4 },
  disabledBtn: { opacity: 0.3 },
});
