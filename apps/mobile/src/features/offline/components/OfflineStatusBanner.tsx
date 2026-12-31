import { Ionicons } from '@expo/vector-icons';
import { type Href, useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileTheme } from '../../../theme/colors';
import { useSyncStore } from '../store/sync-store';

export function OfflineStatusBanner() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { palette } = useMobileTheme();
  const isOnline = useSyncStore((s) => s.isOnline);
  const isSyncing = useSyncStore((s) => s.isSyncing);
  const pendingCount = useSyncStore((s) => s.pendingCount);
  const failedCount = useSyncStore((s) => s.failedCount);
  const conflictCount = useSyncStore((s) => s.conflictCount);

  const hasIssues = failedCount > 0 || conflictCount > 0;
  const visible = !isOnline || isSyncing || pendingCount > 0 || hasIssues;

  if (!visible) return null;

  const bgColor = hasIssues
    ? palette.dangerBg
    : !isOnline
      ? '#fef3c7'
      : palette.surfaceMuted;
  const borderColor = hasIssues
    ? palette.dangerBorder
    : !isOnline
      ? '#f59e0b'
      : palette.border;
  const textColor = hasIssues
    ? palette.danger
    : !isOnline
      ? '#92400e'
      : palette.text;

  const label = hasIssues
    ? `${conflictCount + failedCount} sync issue${conflictCount + failedCount === 1 ? '' : 's'} — Tap to resolve`
    : !isOnline
      ? `Offline mode${pendingCount > 0 ? ` · ${pendingCount} pending` : ' · Cached data'}`
      : isSyncing
        ? `Syncing ${pendingCount} change${pendingCount === 1 ? '' : 's'}...`
        : `${pendingCount} change${pendingCount === 1 ? '' : 's'} waiting to sync`;

  return (
    <Pressable
      onPress={() => router.push('/sync' as Href)}
      style={[
        styles.banner,
        {
          paddingTop: Math.max(insets.top, 6),
          backgroundColor: bgColor,
          borderBottomColor: borderColor,
        },
      ]}
    >
      <View style={styles.row}>
        <Ionicons
          name={
            hasIssues
              ? 'warning-outline'
              : !isOnline
                ? 'cloud-offline-outline'
                : 'sync-outline'
          }
          size={16}
          color={textColor}
        />
        <Text style={[styles.text, { color: textColor }]} numberOfLines={1}>
          {label}
        </Text>
        <Ionicons name="chevron-forward" size={14} color={textColor} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  banner: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  text: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
});
