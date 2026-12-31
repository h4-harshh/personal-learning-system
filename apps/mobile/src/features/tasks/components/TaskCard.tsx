import { Ionicons } from '@expo/vector-icons';
import type { Folder, Tag, Task } from '@pls/shared-types';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { PriorityBadge, StatusBadge } from '../../../components/ui';
import { isLocalEntityId } from '../../offline/db/offline-repository';
import { useMobileTheme } from '../../../theme/colors';
import { formatDueDate, isTaskOverdue } from '../../../utils/date-boundaries';

export function TaskCard({
  task,
  timeZone,
  startOfTodayIso,
  folderMap,
  tagMap,
  onPress,
  onToggleComplete,
}: {
  task: Task;
  timeZone: string;
  startOfTodayIso: string;
  folderMap?: Map<string, Folder>;
  tagMap?: Map<string, Tag>;
  onPress: () => void;
  onToggleComplete: () => void;
}) {
  const { palette } = useMobileTheme();
  const isCompleted = task.status === 'completed';
  const overdue = isTaskOverdue(task, startOfTodayIso);
  const folders = task.folderIds
    .map((id) => folderMap?.get(id))
    .filter((f): f is Folder => Boolean(f));
  const tags = task.tagIds.map((id) => tagMap?.get(id)).filter((t): t is Tag => Boolean(t));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Open task ${task.title}`}
      onPress={onPress}
      style={[
        styles.card,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.row}>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={
            isCompleted ? `Reopen ${task.title}` : `Complete ${task.title}`
          }
          accessibilityState={{ checked: isCompleted }}
          onPress={(e) => {
            e.stopPropagation();
            onToggleComplete();
          }}
          style={[
            styles.checkbox,
            {
              borderColor: isCompleted ? palette.primary : palette.border,
              backgroundColor: isCompleted ? palette.primary : 'transparent',
            },
          ]}
        >
          {isCompleted ? (
            <Ionicons name="checkmark" size={14} color={palette.primaryText} />
          ) : null}
        </Pressable>

        <View style={styles.body}>
          <Text
            style={[
              styles.title,
              {
                color: isCompleted ? palette.textMuted : palette.text,
                textDecorationLine: isCompleted ? 'line-through' : 'none',
              },
            ]}
            numberOfLines={2}
          >
            {task.title}
          </Text>

          {task.description ? (
            <Text style={[styles.desc, { color: palette.textMuted }]} numberOfLines={2}>
              {task.description}
            </Text>
          ) : null}

          <View style={styles.metaRow}>
            <StatusBadge status={task.status} />
            <PriorityBadge priority={task.priority} />
            {isLocalEntityId(task.id) ? (
              <Text style={{ fontSize: 11, fontWeight: '600', color: '#f59e0b' }}>
                Pending sync
              </Text>
            ) : null}
            {task.dueDate ? (
              <Text
                style={[
                  styles.dueText,
                  { color: overdue ? palette.danger : palette.textMuted },
                ]}
              >
                {overdue ? 'Overdue · ' : ''}
                {formatDueDate(task.dueDate, timeZone)}
              </Text>
            ) : null}
          </View>

          {folders.length > 0 || tags.length > 0 ? (
            <View style={styles.chipsRow}>
              {folders.slice(0, 2).map((f) => (
                <View
                  key={f.id}
                  style={[
                    styles.chip,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Ionicons
                    name="folder-outline"
                    size={11}
                    color={f.color || palette.primary}
                  />
                  <Text style={[styles.chipText, { color: palette.text }]} numberOfLines={1}>
                    {f.name}
                  </Text>
                </View>
              ))}
              {tags.slice(0, 3).map((tag) => (
                <View
                  key={tag.id}
                  style={[
                    styles.chip,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text
                    style={[styles.chipText, { color: tag.color || palette.primary }]}
                    numberOfLines={1}
                  >
                    #{tag.name}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  body: {
    flex: 1,
    gap: 6,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  desc: {
    fontSize: 13,
    lineHeight: 18,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  dueText: {
    fontSize: 12,
    fontWeight: '500',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    maxWidth: 130,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '500',
  },
});
