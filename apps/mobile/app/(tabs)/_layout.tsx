import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useState } from 'react';
import { Pressable } from 'react-native';
import { GlobalSearchModal } from '../../src/features/search/components/GlobalSearchModal';
import { useMobileTheme } from '../../src/theme/colors';

export default function TabsLayout() {
  const { palette } = useMobileTheme();
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <Tabs
        screenOptions={{
          headerStyle: { backgroundColor: palette.surface },
          headerTintColor: palette.text,
          headerRight: () => (
            <Pressable
              accessibilityLabel="Global search"
              onPress={() => setSearchOpen(true)}
              style={{ paddingHorizontal: 14, paddingVertical: 6 }}
            >
              <Ionicons name="search-outline" size={22} color={palette.text} />
            </Pressable>
          ),
          tabBarStyle: {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
          },
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
        }}
      >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="home-outline"
              size={size}
              color={typeof color === 'string' ? color : palette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="tasks"
        options={{
          title: 'Tasks',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="checkbox-outline"
              size={size}
              color={typeof color === 'string' ? color : palette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="roadmaps"
        options={{
          title: 'Roadmaps',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="map-outline"
              size={size}
              color={typeof color === 'string' ? color : palette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: 'Calendar',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="calendar-outline"
              size={size}
              color={typeof color === 'string' ? color : palette.textMuted}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="settings-outline"
              size={size}
              color={typeof color === 'string' ? color : palette.textMuted}
            />
          ),
        }}
      />
      </Tabs>
      <GlobalSearchModal visible={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
