import { ApiClientError } from '@pls/api-client';
import type { Roadmap, RoadmapStatus } from '@pls/shared-types';
import { createRoadmapSchema, updateRoadmapSchema } from '@pls/shared-validation';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { PRESET_COLORS } from '../../../utils/folder-helpers';
import { useCreateRoadmap, useUpdateRoadmap } from '../hooks/useRoadmaps';

const STATUS_OPTIONS: Array<{ value: RoadmapStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
  { value: 'archived', label: 'Archived' },
];

export function RoadmapFormModal({
  visible,
  roadmap,
  onClose,
}: {
  visible: boolean;
  roadmap: Roadmap | null;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createRoadmap = useCreateRoadmap();
  const updateRoadmap = useUpdateRoadmap(roadmap?.id ?? '');

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<RoadmapStatus>('active');
  const [color, setColor] = useState<string>(PRESET_COLORS[0]);
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [apiError, setApiError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setTitleError(undefined);
    setApiError(null);
    if (roadmap) {
      setTitle(roadmap.title);
      setDescription(roadmap.description ?? '');
      setCategory(roadmap.category ?? '');
      setStatus(roadmap.status);
      setColor(roadmap.color || PRESET_COLORS[0]);
    } else {
      setTitle('');
      setDescription('');
      setCategory('');
      setStatus('active');
      setColor(PRESET_COLORS[0]);
    }
  }, [visible, roadmap]);

  const isSubmitting = createRoadmap.isPending || updateRoadmap.isPending;

  async function handleSubmit() {
    if (isSubmitting) return;
    setTitleError(undefined);
    setApiError(null);

    if (roadmap) {
      const payload = {
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        category: category.trim() ? category.trim() : null,
        status,
        color,
      };
      const parsed = updateRoadmapSchema.safeParse(payload);
      if (!parsed.success) {
        setTitleError(parsed.error.flatten().fieldErrors.title?.[0] ?? 'Invalid roadmap');
        return;
      }
      try {
        await updateRoadmap.mutateAsync(parsed.data);
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to update roadmap');
      }
    } else {
      const payload = {
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        ...(category.trim() ? { category: category.trim() } : {}),
        status,
        color,
      };
      const parsed = createRoadmapSchema.safeParse(payload);
      if (!parsed.success) {
        setTitleError(parsed.error.flatten().fieldErrors.title?.[0] ?? 'Invalid roadmap');
        return;
      }
      try {
        await createRoadmap.mutateAsync(parsed.data);
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to create roadmap');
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
              {roadmap ? 'Edit Roadmap' : 'New Roadmap'}
            </Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {apiError ? <ErrorMessage message={apiError} /> : null}

            <TextInputField
              label="Roadmap Title"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Backend Engineering"
              error={titleError}
            />

            <TextInputField
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Optional learning goal"
              multiline
              numberOfLines={3}
            />

            <TextInputField
              label="Category"
              value={category}
              onChangeText={setCategory}
              placeholder="e.g. System Design"
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Status</Text>
              <View style={styles.chips}>
                {STATUS_OPTIONS.map((opt) => {
                  const active = status === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setStatus(opt.value)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          fontSize: 12,
                          fontWeight: '600',
                          color: active ? palette.primaryText : palette.text,
                        }}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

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
          </ScrollView>

          <PrimaryButton
            label={roadmap ? 'Save Changes' : 'Create Roadmap'}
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
    maxHeight: '88%',
    gap: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 18, fontWeight: '700' },
  closeBtn: { height: 34, paddingHorizontal: 12 },
  scroll: { gap: 14, paddingBottom: 12 },
  group: { gap: 8 },
  label: { fontSize: 13, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, borderWidth: 1 },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
});
