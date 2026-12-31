import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useMobileTheme } from '../../theme/colors';

export interface TextInputFieldProps extends TextInputProps {
  label: string;
  error?: string;
  passwordToggle?: boolean;
}

export function TextInputField({
  label,
  error,
  passwordToggle = false,
  secureTextEntry,
  style,
  ...props
}: TextInputFieldProps) {
  const { palette } = useMobileTheme();
  const [hidden, setHidden] = useState(Boolean(secureTextEntry));

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          {
            backgroundColor: palette.inputBg,
            borderColor: error ? palette.danger : palette.border,
          },
        ]}
      >
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={palette.textMuted}
          secureTextEntry={passwordToggle ? hidden : secureTextEntry}
          style={[styles.input, { color: palette.text }, style]}
          {...props}
        />
        {passwordToggle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? `Show ${label}` : `Hide ${label}`}
            onPress={() => setHidden((prev) => !prev)}
            style={styles.eyeButton}
          >
            <Ionicons
              name={hidden ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={palette.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text accessibilityRole="alert" style={[styles.error, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 48,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 10,
  },
  eyeButton: {
    padding: 6,
    marginLeft: 4,
  },
  error: {
    fontSize: 12,
  },
});
