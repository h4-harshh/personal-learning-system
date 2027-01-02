import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SearchInput, SecondaryButton } from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { filterTimeZones, getAvailableTimeZones } from '../utils/settings-helpers';

export function TimezonePickerModal({
  visible,
  selectedTimeZone,
  saving,
  onSelect,
  onClose,
}: {
  visible: boolean;
  selectedTimeZone: string;
  saving?: boolean;
  onSelect: (timeZone: string) => void;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const [search, setSearch] = useState('');

  const allZones = useMemo(() => getAvailableTimeZones(), []);
  const filtered = useMemo(() => filterTimeZones(allZones, search), [allZones, search]);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, { backgroundColor: palette.surface }]}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: palette.text }]}>Select Timezone</Text>
            <Pressable onPress={onClose} accessibilityLabel="Close timezone picker">
              <Ionicons name="close" size={22} color={palette.textMuted} />
            </Pressable>
          </View>

          <SearchInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search IANA timezone (e.g. Asia/Kolkata)..."
            accessibilityLabel="Search timezones"
          />

          <FlatList
            data={filtered}
            keyExtractor={(item) => item}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            renderItem={({ item }) => {
              const active = item === selectedTimeZone;
              return (
                <Pressable
                  disabled={saving}
                  onPress={() => onSelect(item)}
                  style={[
                    styles.row,
                    {
                      borderBottomColor: palette.border,
                      backgroundColor: active ? palette.surfaceMuted : 'transparent',
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.tzText,
                      {
                        color: active ? palette.primary : palette.text,
                        fontWeight: active ? '700' : '400',
                      },
                    ]}
                  >
                    {item}
                  </Text>
                  {active ? (
                    <Ionicons name="checkmark" size={18} color={palette.primary} />
                  ) : null}
                </Pressable>
              );
            }}
            ListEmptyComponent={
              <Text style={[styles.empty, { color: palette.textMuted }]}>
                No matching IANA timezone found.
              </Text>
            }
          />

          <SecondaryButton label="Cancel" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '82%',
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  list: {
    maxHeight: 380,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tzText: {
    fontSize: 14,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: 24,
    fontSize: 13,
  },
});
