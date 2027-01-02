import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  EmptyState,
  ErrorMessage,
  LoadingIndicator,
  PriorityBadge,
  SearchInput,
  SecondaryButton,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { useSyncStore } from '../../offline/store/sync-store';
import { useGlobalSearch } from '../hooks/useGlobalSearch';
import {
  GLOBAL_SEARCH_DEBOUNCE_MS,
  hasGlobalSearchResults,
  normalizeSearchQuery,
  shouldExecuteGlobalSearch,
} from '../utils/global-search-helpers';

export function GlobalSearchModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const { palette } = useMobileTheme();
  const isOnline = useSyncStore((s) => s.isOnline);

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setDebouncedQuery('');
    }
  }, [visible]);

  useEffect(() => {
    const trimmed = normalizeSearchQuery(query);
    if (!trimmed) {
      setDebouncedQuery('');
      return;
    }
    const timer = setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, GLOBAL_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const searchQuery = useGlobalSearch(debouncedQuery, visible);
  const hasQuery = shouldExecuteGlobalSearch(debouncedQuery);
  const results = searchQuery.data;
  const hasResults = hasGlobalSearchResults(results);
  const showCachedNotice = !isOnline || Boolean(results?.fromCache);

  function navigateTo(href: Href) {
    onClose();
    router.push(href);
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
            <Text style={[styles.heading, { color: palette.text }]}>Quick Search</Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <SearchInput
            value={query}
            onChangeText={setQuery}
            placeholder="Search tasks, roadmaps, and notes..."
            accessibilityLabel="Global search input"
          />

          {showCachedNotice ? (
            <View
              style={[
                styles.cacheBanner,
                { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '600' }}>
                Offline: searching locally cached tasks, roadmaps, and notes.
              </Text>
            </View>
          ) : null}

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {!hasQuery ? (
              <EmptyState
                icon="search-outline"
                title="Search your workspace"
                description="Type to search across tasks, learning roadmaps, and Markdown notes."
              />
            ) : searchQuery.isLoading ? (
              <LoadingIndicator label="Searching..." />
            ) : searchQuery.isError ? (
              <ErrorMessage
                message="Search failed. Please try again."
                onRetry={() => void searchQuery.refetch()}
              />
            ) : !hasResults ? (
              <EmptyState
                icon="search-outline"
                title="No matching results"
                description={`Nothing found for "${debouncedQuery}".`}
              />
            ) : (
              <View style={styles.groups}>
                {results && results.tasks.length > 0 ? (
                  <View style={styles.group}>
                    <Text style={[styles.groupTitle, { color: palette.textMuted }]}>
                      Tasks ({results.tasks.length})
                    </Text>
                    {results.tasks.map((task) => (
                      <Pressable
                        key={task.id}
                        onPress={() =>
                          navigateTo({ pathname: '/tasks/[id]', params: { id: task.id } })
                        }
                        style={[
                          styles.row,
                          { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                        ]}
                      >
                        <Ionicons name="checkbox-outline" size={16} color={palette.primary} />
                        <View style={styles.rowText}>
                          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
                            {task.title}
                          </Text>
                          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                            Status: {task.status.replace('_', ' ')}
                          </Text>
                        </View>
                        <PriorityBadge priority={task.priority} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {results && results.roadmaps.length > 0 ? (
                  <View style={styles.group}>
                    <Text style={[styles.groupTitle, { color: palette.textMuted }]}>
                      Roadmaps ({results.roadmaps.length})
                    </Text>
                    {results.roadmaps.map((roadmap) => (
                      <Pressable
                        key={roadmap.id}
                        onPress={() =>
                          navigateTo({
                            pathname: '/roadmaps/[id]',
                            params: { id: roadmap.id },
                          })
                        }
                        style={[
                          styles.row,
                          { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                        ]}
                      >
                        <Ionicons name="map-outline" size={16} color={palette.primary} />
                        <View style={styles.rowText}>
                          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
                            {roadmap.title}
                          </Text>
                          {roadmap.description ? (
                            <Text
                              style={{ color: palette.textMuted, fontSize: 12 }}
                              numberOfLines={1}
                            >
                              {roadmap.description}
                            </Text>
                          ) : null}
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}

                {results && results.notes.length > 0 ? (
                  <View style={styles.group}>
                    <Text style={[styles.groupTitle, { color: palette.textMuted }]}>
                      Notes ({results.notes.length})
                    </Text>
                    {results.notes.map((note) => (
                      <Pressable
                        key={note.id}
                        onPress={() => navigateTo(`/notes/${note.id}` as Href)}
                        style={[
                          styles.row,
                          { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                        ]}
                      >
                        <Ionicons
                          name="document-text-outline"
                          size={16}
                          color={palette.primary}
                        />
                        <View style={styles.rowText}>
                          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '600' }}>
                            {note.title}
                          </Text>
                          <Text
                            style={{ color: palette.textMuted, fontSize: 12 }}
                            numberOfLines={1}
                          >
                            {note.content.trim() || 'Empty note'}
                          </Text>
                        </View>
                        <Ionicons name="chevron-forward" size={16} color={palette.textMuted} />
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          </ScrollView>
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
    height: '88%',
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
  cacheBanner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  scroll: {
    gap: 12,
    paddingBottom: 24,
  },
  groups: {
    gap: 16,
  },
  group: {
    gap: 8,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
});
