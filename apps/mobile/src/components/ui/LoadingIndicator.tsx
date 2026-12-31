import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useMobileTheme } from '../../theme/colors';

export function LoadingIndicator({ label = 'Loading...' }: { label?: string }) {
  const { palette } = useMobileTheme();
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={palette.primary} />
      <Text style={[styles.label, { color: palette.textMuted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    padding: 24,
  },
  label: {
    fontSize: 14,
  },
});
