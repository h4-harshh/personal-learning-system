import { StyleSheet, Text, View } from 'react-native';
import { useMobileTheme } from '../../theme/colors';
import { SecondaryButton } from './Button';

export function ErrorMessage({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { palette } = useMobileTheme();

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.box,
        { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
      ]}
    >
      <Text style={[styles.text, { color: palette.danger }]}>{message}</Text>
      {onRetry ? (
        <SecondaryButton label="Retry" onPress={onRetry} style={styles.retryButton} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  text: {
    fontSize: 13,
    lineHeight: 18,
  },
  retryButton: {
    height: 40,
  },
});
