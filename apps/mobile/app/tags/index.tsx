import { Ionicons } from '@expo/vector-icons';
import type { Tag } from '@pls/shared-types';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import {
  AppHeader,
  ConfirmationDialog,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  ScreenContainer,
} from '../../src/components/ui';
import { TagFormModal } from '../../src/features/tags/components/TagFormModal';
import { useDeleteTag, useTagsList } from '../../src/features/tags/hooks/useTags';
import { useMobileTheme } from '../../src/theme/colors';

export default function TagsScreen() {
  const router = useRouter();
  const { palette } = useMobileTheme();
  const tagsQuery = useTagsList();
  const deleteTag = useDeleteTag();

  const [formOpen, setFormOpen] = useState(false);
  const [editingTag, setEditingTag] = useState<Tag | null>(null);
  const [deletingTag, setDeletingTag] = useState<Tag | null>(null);

  const tags = tagsQuery.data ?? [];

  async function handleConfirmDelete() {
    if (!deletingTag) return;
    await deleteTag.mutateAsync(deletingTag.id);
    setDeletingTag(null);
  }

  return (
    <ScreenContainer>
      <AppHeader
        title="Tags"
        subtitle="Label and filter tasks across folders"
        onBack={() => router.back()}
        rightAction={
          <PrimaryButton
            label="+ Tag"
            onPress={() => {
              setEditingTag(null);
              setFormOpen(true);
            }}
            style={styles.addBtn}
          />
        }
      />

      {tagsQuery.isLoading ? (
        <LoadingIndicator label="Loading tags..." />
      ) : tagsQuery.isError ? (
        <ErrorMessage message="Failed to load tags." onRetry={() => void tagsQuery.refetch()} />
      ) : (
        <FlatList
          data={tags}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={tagsQuery.isRefetching}
              onRefresh={() => void tagsQuery.refetch()}
            />
          }
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <EmptyState
              icon="pricetag-outline"
              title="No tags yet"
              description="Create tags like #dsa or #revision to organize your tasks."
            />
          }
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          renderItem={({ item }) => (
            <View
              style={[
                styles.row,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Pressable
                onPress={() => router.push(`/(tabs)/tasks?tagId=${item.id}`)}
                style={styles.left}
              >
                <View
                  style={[styles.dot, { backgroundColor: item.color || palette.primary }]}
                />
                <Text style={[styles.name, { color: palette.text }]}>#{item.name}</Text>
              </Pressable>

              <View style={styles.actions}>
                <Pressable
                  accessibilityLabel={`Edit ${item.name}`}
                  onPress={() => {
                    setEditingTag(item);
                    setFormOpen(true);
                  }}
                  style={styles.actionBtn}
                >
                  <Ionicons name="pencil-outline" size={16} color={palette.textMuted} />
                </Pressable>
                <Pressable
                  accessibilityLabel={`Delete ${item.name}`}
                  onPress={() => setDeletingTag(item)}
                  style={styles.actionBtn}
                >
                  <Ionicons name="trash-outline" size={16} color={palette.danger} />
                </Pressable>
              </View>
            </View>
          )}
        />
      )}

      <TagFormModal
        visible={formOpen}
        tag={editingTag}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmationDialog
        visible={Boolean(deletingTag)}
        title="Delete Tag"
        description={`Delete tag "#${deletingTag?.name}"? Associated tasks will remain intact.`}
        confirmLabel="Delete"
        loading={deleteTag.isPending}
        onCancel={() => setDeletingTag(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  addBtn: { height: 38, paddingHorizontal: 12 },
  list: { paddingBottom: 28 },
  sep: { height: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  left: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  name: { fontSize: 15, fontWeight: '600' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionBtn: { padding: 6 },
});
