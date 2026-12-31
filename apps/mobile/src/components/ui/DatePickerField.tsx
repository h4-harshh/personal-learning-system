import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useMobileTheme } from '../../theme/colors';
import { formatDueDate } from '../../utils/date-boundaries';

export function DatePickerField({
  label,
  valueIso,
  onChangeIso,
  error,
}: {
  label: string;
  valueIso: string | null;
  onChangeIso: (nextIso: string | null) => void;
  error?: string;
}) {
  const { palette } = useMobileTheme();
  const [showPicker, setShowPicker] = useState(false);

  const currentDate = valueIso ? new Date(valueIso) : new Date();

  function handleChange(event: DateTimePickerEvent, selected?: Date) {
    if (Platform.OS === 'android') {
      setShowPicker(false);
    }
    if (event.type === 'dismissed' || !selected) return;
    const endOfDay = new Date(selected);
    endOfDay.setHours(18, 0, 0, 0);
    onChangeIso(endOfDay.toISOString());
  }

  function setPresetDays(daysFromToday: number) {
    const d = new Date();
    d.setDate(d.getDate() + daysFromToday);
    d.setHours(18, 0, 0, 0);
    onChangeIso(d.toISOString());
  }

  return (
    <View style={styles.wrapper}>
      <Text style={[styles.label, { color: palette.text }]}>{label}</Text>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pick ${label}`}
          onPress={() => setShowPicker((prev) => !prev)}
          style={[
            styles.valueBox,
            {
              backgroundColor: palette.inputBg,
              borderColor: error ? palette.danger : palette.border,
            },
          ]}
        >
          <Text style={{ color: valueIso ? palette.text : palette.textMuted, fontSize: 14 }}>
            {valueIso ? formatDueDate(valueIso) : `Select ${label.toLowerCase()}`}
          </Text>
        </Pressable>

        {valueIso ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Clear ${label}`}
            onPress={() => onChangeIso(null)}
            style={[styles.chip, { borderColor: palette.border, backgroundColor: palette.surface }]}
          >
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>Clear</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.presets}>
        <Pressable
          onPress={() => setPresetDays(0)}
          style={[styles.chip, { borderColor: palette.border, backgroundColor: palette.surfaceMuted }]}
        >
          <Text style={{ color: palette.text, fontSize: 11, fontWeight: '500' }}>Today</Text>
        </Pressable>
        <Pressable
          onPress={() => setPresetDays(1)}
          style={[styles.chip, { borderColor: palette.border, backgroundColor: palette.surfaceMuted }]}
        >
          <Text style={{ color: palette.text, fontSize: 11, fontWeight: '500' }}>Tomorrow</Text>
        </Pressable>
        <Pressable
          onPress={() => setPresetDays(7)}
          style={[styles.chip, { borderColor: palette.border, backgroundColor: palette.surfaceMuted }]}
        >
          <Text style={{ color: palette.text, fontSize: 11, fontWeight: '500' }}>+7 days</Text>
        </Pressable>
      </View>

      {showPicker ? (
        <DateTimePicker
          value={Number.isNaN(currentDate.getTime()) ? new Date() : currentDate}
          mode="date"
          display="default"
          onChange={handleChange}
        />
      ) : null}

      {error ? (
        <Text accessibilityRole="alert" style={[styles.error, { color: palette.danger }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  valueBox: {
    flex: 1,
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  presets: { flexDirection: 'row', gap: 8 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  error: { fontSize: 12 },
});
