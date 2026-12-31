import { QueryClientProvider } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { type Href, Slot, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  ErrorMessage,
  LoadingIndicator,
  ScreenContainer,
  SecondaryButton,
} from '../src/components/ui';
import {
  configureForegroundNotificationHandler,
  extractNotificationTarget,
} from '../src/features/notifications/revision-notifications';
import { OfflineStatusBanner } from '../src/features/offline/components/OfflineStatusBanner';
import { useNetworkAndSyncBridge } from '../src/features/offline/hooks/useOfflineSync';
import { bootstrapMobileSession } from '../src/lib/api';
import { resolveAuthRedirect } from '../src/lib/auth-routing';
import { mobileQueryClient } from '../src/lib/query-client';
import { useAuthStore } from '../src/store/auth';
import { useMobileTheme } from '../src/theme/colors';

function AuthGate({ children }: { children: React.ReactNode }) {
  useNetworkAndSyncBridge();
  const status = useAuthStore((s) => s.status);
  const bootstrapError = useAuthStore((s) => s.bootstrapError);
  const clearSession = useAuthStore((s) => s.clearSession);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (status === 'idle') {
      void bootstrapMobileSession();
    }
  }, [status]);

  useEffect(() => {
    const target = resolveAuthRedirect(status, segments);
    if (target) {
      router.replace(target);
    }
  }, [status, segments, router]);

  useEffect(() => {
    configureForegroundNotificationHandler();
    if (status !== 'authenticated') return;

    function navigateToTarget(data: Record<string, unknown> | undefined) {
      const target = extractNotificationTarget(data);
      if (!target) return;
      if (target.taskId) {
        router.push({ pathname: '/tasks/[id]', params: { id: target.taskId } });
      } else if (target.roadmapNodeId) {
        router.push({
          pathname: '/roadmaps/topic/[nodeId]',
          params: { nodeId: target.roadmapNodeId },
        } as Href);
      } else {
        router.push('/revisions' as Href);
      }
    }

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      navigateToTarget(
        response.notification.request.content.data as Record<string, unknown> | undefined,
      );
    });

    void Notifications.getLastNotificationResponseAsync().then((last) => {
      if (last) {
        navigateToTarget(
          last.notification.request.content.data as Record<string, unknown> | undefined,
        );
      }
    });

    return () => sub.remove();
  }, [status, router]);

  if (status === 'idle' || status === 'checking') {
    return (
      <ScreenContainer>
        <LoadingIndicator label="Restoring session..." />
      </ScreenContainer>
    );
  }

  if (status === 'network_error') {
    return (
      <ScreenContainer contentStyle={styles.center}>
        <View style={styles.errorWrap}>
          <ErrorMessage
            message={bootstrapError ?? 'Unable to connect to the server.'}
            onRetry={() => void bootstrapMobileSession()}
          />
          <SecondaryButton label="Sign in with another account" onPress={clearSession} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      {status === 'authenticated' ? <OfflineStatusBanner /> : null}
      {children}
    </View>
  );
}

export default function RootLayout() {
  const { isDark } = useMobileTheme();

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={mobileQueryClient}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <AuthGate>
          <Slot />
        </AuthGate>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    justifyContent: 'center',
  },
  errorWrap: {
    gap: 12,
  },
});
