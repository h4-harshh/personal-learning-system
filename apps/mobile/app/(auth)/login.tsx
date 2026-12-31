import { ApiClientError } from '@pls/api-client';
import { APP_CONFIG } from '@pls/config';
import { loginSchema } from '@pls/shared-validation';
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
import { loginMobileSession, NetworkRequestError } from '../../src/lib/api';
import { useMobileTheme } from '../../src/theme/colors';

export default function LoginScreen() {
  const { palette } = useMobileTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const [apiError, setApiError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
    setApiError(null);
    setFieldErrors({});

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const flattened = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        email: flattened.email?.[0],
        password: flattened.password?.[0],
      });
      return;
    }

    setSubmitting(true);
    try {
      await loginMobileSession(parsed.data);
    } catch (err) {
      if (err instanceof NetworkRequestError) {
        setApiError(err.message);
      } else if (err instanceof ApiClientError) {
        setApiError(err.message);
      } else {
        setApiError('Unable to sign in. Please try again.');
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
        <Text style={[styles.title, { color: palette.text }]}>Welcome back</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Sign in to your {APP_CONFIG.name} account
        </Text>
      </View>

      <Card>
        {apiError ? <ErrorMessage message={apiError} /> : null}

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
          placeholder="Enter your password"
          secureTextEntry
          passwordToggle
          autoCapitalize="none"
          autoComplete="password"
          editable={!submitting}
          error={fieldErrors.password}
        />

        <PrimaryButton
          label="Sign In"
          onPress={() => void handleLogin()}
          loading={submitting}
          disabled={submitting}
        />
      </Card>

      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: palette.textMuted }]}>
          Don&apos;t have an account?{' '}
        </Text>
        <Link href="/(auth)/register" style={[styles.footerLink, { color: palette.primary }]}>
          Create account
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
