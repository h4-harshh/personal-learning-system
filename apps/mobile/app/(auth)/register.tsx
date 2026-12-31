import { ApiClientError } from '@pls/api-client';
import { APP_CONFIG } from '@pls/config';
import { registerSchema } from '@pls/shared-validation';
import { Link } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import {
  Card,
  ErrorMessage,
  PrimaryButton,
  ScreenContainer,
  TextInputField,
} from '../../src/components/ui';
import { NetworkRequestError, registerMobileSession } from '../../src/lib/api';
import { useMobileTheme } from '../../src/theme/colors';

interface RegisterFieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
}

export default function RegisterScreen() {
  const { palette } = useMobileTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleRegister() {
    setApiError(null);
    setFieldErrors({});

    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    const parsed = registerSchema.safeParse({ name, email, password, timezone });
    const nextErrors: RegisterFieldErrors = {};

    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      nextErrors.name = flattened.name?.[0];
      nextErrors.email = flattened.email?.[0];
      nextErrors.password = flattened.password?.[0];
    }

    if (password !== confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match';
    }

    if (!parsed.success || nextErrors.confirmPassword) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await registerMobileSession(parsed.data);
    } catch (err) {
      if (err instanceof NetworkRequestError) {
        setApiError(err.message);
      } else if (err instanceof ApiClientError) {
        setApiError(err.message);
      } else {
        setApiError('Unable to create account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScreenContainer scrollable keyboardAware contentStyle={styles.container}>
      <View style={styles.header}>
        <View style={[styles.logoBadge, { backgroundColor: palette.primary }]}>
          <Text style={[styles.logoText, { color: palette.primaryText }]}>
            {APP_CONFIG.shortName}
          </Text>
        </View>
        <Text style={[styles.title, { color: palette.text }]}>Create account</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Start organizing your learning system
        </Text>
      </View>

      <Card>
        {apiError ? <ErrorMessage message={apiError} /> : null}

        <TextInputField
          label="Full Name"
          value={name}
          onChangeText={setName}
          placeholder="Alex Learner"
          autoComplete="name"
          editable={!submitting}
          error={fieldErrors.name}
        />

        <TextInputField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          editable={!submitting}
          error={fieldErrors.email}
        />

        <TextInputField
          label="Password"
          value={password}
          onChangeText={setPassword}
          placeholder="At least 8 characters"
          secureTextEntry
          passwordToggle
          autoCapitalize="none"
          autoComplete="new-password"
          editable={!submitting}
          error={fieldErrors.password}
        />

        <TextInputField
          label="Confirm Password"
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter password"
          secureTextEntry
          passwordToggle
          autoCapitalize="none"
          autoComplete="new-password"
          editable={!submitting}
          error={fieldErrors.confirmPassword}
        />

        <PrimaryButton
          label="Create Account"
          onPress={() => void handleRegister()}
          loading={submitting}
          disabled={submitting}
        />
      </Card>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textMuted }]}>
          Already have an account?{' '}
        </Text>
        <Link href="/(auth)/login" style={[styles.footerLink, { color: palette.primary }]}>
          Sign in
        </Link>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    gap: 20,
  },
  header: {
    alignItems: 'center',
    gap: 8,
  },
  logoBadge: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  logoText: {
    fontSize: 15,
    fontWeight: '700',
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    fontSize: 14,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: '600',
  },
});
