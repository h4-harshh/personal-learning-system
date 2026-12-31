import type { TaskPriority, TaskStatus } from '@pls/shared-types';
import { StyleSheet, Text, View } from 'react-native';
import { useMobileTheme } from '../../theme/colors';

const PRIORITY_META: Record<
  TaskPriority,
  { label: string; bg: string; fg: string; darkBg: string; darkFg: string }
> = {
  low: {
    label: 'Low',
    bg: '#f1f5f9',
    fg: '#475569',
    darkBg: '#1e293b',
    darkFg: '#cbd5e1',
  },
  medium: {
    label: 'Medium',
    bg: '#e0f2fe',
    fg: '#0369a1',
    darkBg: '#0c4a6e',
    darkFg: '#bae6fd',
  },
  high: {
    label: 'High',
    bg: '#fef3c7',
    fg: '#b45309',
    darkBg: '#78350f',
    darkFg: '#fde68a',
  },
  urgent: {
    label: 'Urgent',
    bg: '#fee2e2',
    fg: '#b91c1c',
    darkBg: '#7f1d1d',
    darkFg: '#fecaca',
  },
};

const STATUS_META: Record<
  TaskStatus,
  { label: string; bg: string; fg: string; darkBg: string; darkFg: string }
> = {
  todo: {
    label: 'To Do',
    bg: '#f1f5f9',
    fg: '#334155',
    darkBg: '#1e293b',
    darkFg: '#cbd5e1',
  },
  in_progress: {
    label: 'In Progress',
    bg: '#e0e7ff',
    fg: '#3730a3',
    darkBg: '#312e81',
    darkFg: '#c7d2fe',
  },
  completed: {
    label: 'Completed',
    bg: '#d1fae5',
    fg: '#065f46',
    darkBg: '#064e3b',
    darkFg: '#a7f3d0',
  },
  cancelled: {
    label: 'Cancelled',
    bg: '#f4f4f5',
    fg: '#52525b',
    darkBg: '#27272a',
    darkFg: '#a1a1aa',
  },
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const { isDark } = useMobileTheme();
  const meta = PRIORITY_META[priority];
  return (
    <View style={[styles.badge, { backgroundColor: isDark ? meta.darkBg : meta.bg }]}>
      <Text style={[styles.text, { color: isDark ? meta.darkFg : meta.fg }]}>{meta.label}</Text>
    </View>
  );
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const { isDark } = useMobileTheme();
  const meta = STATUS_META[status];
  return (
    <View style={[styles.badge, { backgroundColor: isDark ? meta.darkBg : meta.bg }]}>
      <Text style={[styles.text, { color: isDark ? meta.darkFg : meta.fg }]}>{meta.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    fontWeight: '600',
  },
});
