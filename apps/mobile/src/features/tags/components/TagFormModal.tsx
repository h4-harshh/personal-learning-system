import { ApiClientError } from '@pls/api-client';
import type { Tag } from '@pls/shared-types';
import { createTagSchema, updateTagSchema } from '@pls/shared-validation';
import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { PRESET_COLORS } from '../../../utils/folder-helpers';
import { useCreateTag, useUpdateTag } from '../hooks/useTags';

export function TagFormModal({
  visible,
  tag,
  onClose,
}: {
  visible: boolean;
  tag: Tag | null;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createTag = useCreateTag();
  const updateTag = useUpdateTag();

  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(PRESET_COLORS[0]);
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setNameError(undefined);
    setApiError(null);
    if (tag) {
      setName(tag.name);
      setColor(tag.color || PRESET_COLORS[0]);
    } else {
      setName('');
      setColor(PRESET_COLORS[0]);
    }
  }, [visible, tag]);

  const isSubmitting = createTag.isPending || updateTag.isPending;

  async function handleSubmit() {
    if (isSubmitting) return;
    setNameError(undefined);
    setApiError(null);

    if (tag) {
      const parsed = updateTagSchema.safeParse({ name: name.trim(), color });
      if (!parsed.success) {
        setNameError(parsed.error.flatten().fieldErrors.name?.[0] ?? 'Invalid tag');
        return;
      }
      try {
        await updateTag.mutateAsync({ id: tag.id, input: parsed.data });
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to update tag');
      }
    } else {
      const parsed = createTagSchema.safeParse({ name: name.trim(), color });
      if (!parsed.success) {
        setNameError(parsed.error.flatten().fieldErrors.name?.[0] ?? 'Invalid tag');
        return;
      }
      try {
        await createTag.mutateAsync(parsed.data);
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to create tag');
      }
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.modal,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.header}>
            <Text style={[styles.heading, { color: palette.text }]}>
              {tag ? 'Edit Tag' : 'New Tag'}
            </Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          {apiError ? <ErrorMessage message={apiError} /> : null}

          <TextInputField
            label="Tag Name"
            value={name}
            onChangeText={setName}
            placeholder="e.g. algorithms"
            autoCapitalize="none"
            error={nameError}
          />

          <View style={styles.group}>
            <Text style={[styles.label, { color: palette.text }]}>Color</Text>
            <View style={styles.chips}>
              {PRESET_COLORS.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setColor(c)}
                  style={[
                    styles.colorDot,
                    { backgroundColor: c, borderWidth: color === c ? 3 : 0, borderColor: palette.text },
                  ]}
                />
              ))}
            </View>
          </View>

          <PrimaryButton
            label={tag ? 'Save Changes' : 'Create Tag'}
            onPress={() => void handleSubmit()}
            loading={isSubmitting}
            disabled={isSubmitting}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.6)', justifyContent: 'flex-end' },
  modal: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    padding: 20,
    gap: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 18, fontWeight: '700' },
  closeBtn: { height: 34, paddingHorizontal: 12 },
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
});
