import { Ionicons } from '@expo/vector-icons';
import type { Roadmap } from '@pls/shared-types';
import { type Href, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ConfirmationDialog,
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PrimaryButton,
  SearchInput,
} from '../../src/components/ui';
import { RoadmapFormModal } from '../../src/features/roadmaps/components/RoadmapFormModal';
import {
  useDeleteRoadmap,
  useRoadmapNodesTree,
  useRoadmapsList,
} from '../../src/features/roadmaps/hooks/useRoadmaps';
import { useMobileTheme } from '../../src/theme/colors';
import { calculateRoadmapProgress } from '../../src/utils/roadmap-helpers';

function RoadmapListCard({
  roadmap,
  onOpen,
  onEdit,
  onDelete,
}: {
  roadmap: Roadmap;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { palette } = useMobileTheme();
  const nodesQuery = useRoadmapNodesTree(roadmap.id);
  const progress = useMemo(
    () => calculateRoadmapProgress(nodesQuery.data ?? []),
    [nodesQuery.data],
  );

  return (
    <Pressable
      onPress={onOpen}
      style={[
        styles.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.cardTop}>
        <View style={styles.cardTitleWrap}>
          <View style={[styles.dot, { backgroundColor: roadmap.color || palette.primary }]} />
          <Text style={[styles.cardTitle, { color: palette.text }]} numberOfLines={1}>
            {roadmap.title}
          </Text>
        </View>
        <View style={styles.actions}>
          <Pressable
            accessibilityLabel={`Edit ${roadmap.title}`}
            onPress={(e) => {
              e.stopPropagation();
              onEdit();
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="pencil-outline" size={16} color={palette.textMuted} />
          </Pressable>
          <Pressable
            accessibilityLabel={`Delete ${roadmap.title}`}
            onPress={(e) => {
              e.stopPropagation();
              onDelete();
            }}
            style={styles.iconBtn}
          >
            <Ionicons name="trash-outline" size={16} color={palette.danger} />
          </Pressable>
        </View>
      </View>

      {roadmap.description ? (
        <Text style={[styles.cardDesc, { color: palette.textMuted }]} numberOfLines={2}>
          {roadmap.description}
        </Text>
      ) : null}

      <View style={styles.progressWrap}>
        <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
          <View
            style={[
              styles.progressFill,
              {
                backgroundColor: roadmap.color || palette.primary,
                width: `${progress.percentage}%`,
              },
            ]}
          />
        </View>
        <Text style={[styles.progressText, { color: palette.textMuted }]}>
          {progress.completed}/{progress.total} ({progress.percentage}%)
        </Text>
      </View>
    </Pressable>
  );
}

export default function RoadmapsTabScreen() {
  const router = useRouter();
  const { palette } = useMobileTheme();
  const roadmapsQuery = useRoadmapsList();
  const deleteRoadmap = useDeleteRoadmap();

  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editingRoadmap, setEditingRoadmap] = useState<Roadmap | null>(null);
  const [deletingRoadmap, setDeletingRoadmap] = useState<Roadmap | null>(null);

  const filteredRoadmaps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = roadmapsQuery.data ?? [];
    if (!q) return list;
    return list.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        (r.description ?? '').toLowerCase().includes(q) ||
        (r.category ?? '').toLowerCase().includes(q),
    );
  }, [roadmapsQuery.data, search]);

  async function handleConfirmDelete() {
    if (!deletingRoadmap) return;
    await deleteRoadmap.mutateAsync(deletingRoadmap.id);
    setDeletingRoadmap(null);
  }

  return (
    <SafeAreaView
      edges={['left', 'right']}
      style={[styles.safe, { backgroundColor: palette.background }]}
    >
      <View style={styles.topBar}>
        <View style={styles.searchWrap}>
          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search roadmaps..."
            accessibilityLabel="Search roadmaps"
          />
        </View>
        <PrimaryButton
          label="+ Roadmap"
          onPress={() => {
            setEditingRoadmap(null);
            setFormOpen(true);
          }}
          style={styles.addBtn}
        />
      </View>

      {roadmapsQuery.isLoading ? (
        <LoadingIndicator label="Loading roadmaps..." />
      ) : roadmapsQuery.isError ? (
        <View style={styles.padded}>
          <ErrorMessage
            message="Failed to load roadmaps."
            onRetry={() => void roadmapsQuery.refetch()}
          />
        </View>
      ) : (
        <FlatList
          data={filteredRoadmaps}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={roadmapsQuery.isRefetching}
              onRefresh={() => void roadmapsQuery.refetch()}
            />
          }
          ListEmptyComponent={
            <EmptyState
              icon="map-outline"
              title="No roadmaps yet"
              description="Create a structured learning roadmap with sections, topics, and linked tasks."
            />
          }
          ItemSeparatorComponent={() => <View style={styles.sep} />}
          renderItem={({ item }) => (
            <RoadmapListCard
              roadmap={item}
              onOpen={() => router.push(`/roadmaps/${item.id}` as Href)}
              onEdit={() => {
                setEditingRoadmap(item);
                setFormOpen(true);
              }}
              onDelete={() => setDeletingRoadmap(item)}
            />
          )}
        />
      )}

      <RoadmapFormModal
        visible={formOpen}
        roadmap={editingRoadmap}
        onClose={() => setFormOpen(false)}
      />

      <ConfirmationDialog
        visible={Boolean(deletingRoadmap)}
        title="Delete Roadmap"
        description={`Delete "${deletingRoadmap?.title}" and all its topics? Linked tasks will remain intact.`}
        confirmLabel="Delete"
        loading={deleteRoadmap.isPending}
        onCancel={() => setDeletingRoadmap(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, paddingBottom: 10 },
  searchWrap: { flex: 1 },
  addBtn: { height: 44, paddingHorizontal: 14 },
  padded: { padding: 16 },
  list: { padding: 16, paddingTop: 6, paddingBottom: 28 },
  sep: { height: 10 },
  card: { borderWidth: 1, borderRadius: 12, padding: 14, gap: 8 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitleWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  cardTitle: { fontSize: 16, fontWeight: '700', flex: 1 },
  actions: { flexDirection: 'row', gap: 4 },
  iconBtn: { padding: 6 },
  cardDesc: { fontSize: 13, lineHeight: 18 },
  progressWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  progressText: { fontSize: 12, fontWeight: '600' },
});
