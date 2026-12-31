import { Ionicons } from '@expo/vector-icons';
import type { Folder, FolderTreeNode } from '@pls/shared-types';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  ScreenContainer,
} from '../../src/components/ui';
import { FolderFormModal } from '../../src/features/folders/components/FolderFormModal';
import {
  useDeleteFolder,
  useFoldersList,
  useFolderTree,
} from '../../src/features/folders/hooks/useFolders';
import { useMobileTheme } from '../../src/theme/colors';
import { getFolderIonicon } from '../../src/utils/folder-helpers';

function FolderNodeItem({
  node,
  depth,
  expandedIds,
  onToggleExpand,
  onOpenTasks,
  onAddSubfolder,
  onEdit,
  onDelete,
}: {
  node: FolderTreeNode;
  depth: number;
  expandedIds: Set<string>;
  onToggleExpand: (id: string) => void;
  onOpenTasks: (id: string) => void;
  onAddSubfolder: (parentId: string) => void;
  onEdit: (folder: Folder) => void;
  onDelete: (folder: Folder) => void;
}) {
  const { palette } = useMobileTheme();
  const hasChildren = node.children.length > 0;
  const isExpanded = expandedIds.has(node.id);

  return (
    <View style={styles.nodeGroup}>
      <View
        style={[
          styles.folderRow,
          {
            marginLeft: Math.min(depth, 4) * 16,
            backgroundColor: palette.surface,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={styles.folderLeft}>
          {hasChildren ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name}`}
              onPress={() => onToggleExpand(node.id)}
              style={styles.expandBtn}
            >
              <Ionicons
                name={isExpanded ? 'chevron-down' : 'chevron-forward'}
                size={18}
                color={palette.textMuted}
              />
            </Pressable>
          ) : (
            <View style={styles.expandSpacer} />
          )}

          <Pressable
            onPress={() => onOpenTasks(node.id)}
            style={styles.folderTitleTap}
          >
            <Ionicons
              name={getFolderIonicon(node.icon)}
              size={18}
              color={node.color || palette.primary}
            />
            <Text style={[styles.folderName, { color: palette.text }]} numberOfLines={1}>
              {node.name}
            </Text>
          </Pressable>
        </View>

        <View style={styles.folderActions}>
          <Pressable
            accessibilityLabel={`Add subfolder to ${node.name}`}
            onPress={() => onAddSubfolder(node.id)}
            style={styles.actionBtn}
          >
            <Ionicons name="add-outline" size={18} color={palette.textMuted} />
          </Pressable>
          <Pressable
            accessibilityLabel={`Edit ${node.name}`}
            onPress={() => onEdit(node)}
            style={styles.actionBtn}
          >
            <Ionicons name="pencil-outline" size={16} color={palette.textMuted} />
          </Pressable>
          <Pressable
            accessibilityLabel={`Delete ${node.name}`}
            onPress={() => onDelete(node)}
            style={styles.actionBtn}
          >
            <Ionicons name="trash-outline" size={16} color={palette.danger} />
          </Pressable>
        </View>
      </View>

      {hasChildren && isExpanded
        ? node.children.map((child) => (
            <FolderNodeItem
              key={child.id}
              node={child}
              depth={depth + 1}
              expandedIds={expandedIds}
              onToggleExpand={onToggleExpand}
              onOpenTasks={onOpenTasks}
              onAddSubfolder={onAddSubfolder}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))
        : null}
    </View>
  );
}

export default function FoldersScreen() {
  const router = useRouter();
  const treeQuery = useFolderTree();
  const flatQuery = useFoldersList();
  const deleteFolder = useDeleteFolder();

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => new Set());
  const [formOpen, setFormOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null);
  const [defaultParentId, setDefaultParentId] = useState<string | null>(null);
  const [deletingFolder, setDeletingFolder] = useState<Folder | null>(null);

  const tree = treeQuery.data ?? [];
  const allFolders = flatQuery.data ?? [];

  const expandedIds = new Set<string>(
    allFolders.filter((f) => !collapsedIds.has(f.id)).map((f) => f.id),
  );

  function toggleExpand(id: string) {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleConfirmDelete() {
    if (!deletingFolder) return;
    await deleteFolder.mutateAsync(deletingFolder.id);
    setDeletingFolder(null);
  }

  return (
    <ScreenContainer>
      <AppHeader
        title="Folders"
        subtitle="Organize tasks hierarchically"
        onBack={() => router.back()}
        rightAction={
          <PrimaryButton
            label="+ Folder"
            onPress={() => {
              setEditingFolder(null);
              setDefaultParentId(null);
              setFormOpen(true);
            }}
            style={styles.addBtn}
          />
        }
      />

      {treeQuery.isLoading ? (
        <LoadingIndicator label="Loading folders..." />
      ) : treeQuery.isError ? (
        <ErrorMessage
          message="Failed to load folders."
          onRetry={() => void treeQuery.refetch()}
        />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scroll}
          refreshControl={
            <RefreshControl
              refreshing={treeQuery.isRefetching}
              onRefresh={() => {
                void treeQuery.refetch();
                void flatQuery.refetch();
              }}
            />
          }
        >
          {tree.length === 0 ? (
            <EmptyState
              icon="folder-outline"
              title="No folders yet"
              description="Create folders to group related study tasks."
            />
          ) : (
            tree.map((node) => (
              <FolderNodeItem
                key={node.id}
                node={node}
                depth={0}
                expandedIds={expandedIds}
                onToggleExpand={toggleExpand}
                onOpenTasks={(id) => router.push(`/(tabs)/tasks?folderId=${id}`)}
                onAddSubfolder={(parentId) => {
                  setEditingFolder(null);
                  setDefaultParentId(parentId);
                  setFormOpen(true);
                }}
                onEdit={(f) => {
                  setEditingFolder(f);
                  setDefaultParentId(null);
                  setFormOpen(true);
                }}
                onDelete={(f) => setDeletingFolder(f)}
              />
            ))
          )}
        </ScrollView>
      )}

      <FolderFormModal
        visible={formOpen}
        folder={editingFolder}
        folders={allFolders}
        defaultParentId={defaultParentId}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmationDialog
        visible={Boolean(deletingFolder)}
        title="Delete Folder"
        description={`Delete "${deletingFolder?.name}"? Tasks inside will be kept and unlinked from this folder.`}
        confirmLabel="Delete"
        loading={deleteFolder.isPending}
        onCancel={() => setDeletingFolder(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  addBtn: { height: 38, paddingHorizontal: 12 },
  scroll: { gap: 8, paddingBottom: 28 },
  nodeGroup: { gap: 8 },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  folderLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  expandBtn: { padding: 4 },
  expandSpacer: { width: 26 },
  folderTitleTap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  folderName: { fontSize: 15, fontWeight: '600', flex: 1 },
  folderActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionBtn: { padding: 6 },
});
