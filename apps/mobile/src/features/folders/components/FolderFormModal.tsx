import { Ionicons } from '@expo/vector-icons';
import { ApiClientError } from '@pls/api-client';
import type { Folder } from '@pls/shared-types';
import { createFolderSchema, updateFolderSchema } from '@pls/shared-validation';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import {
  FOLDER_ICON_OPTIONS,
  getDescendantIds,
  PRESET_COLORS,
} from '../../../utils/folder-helpers';
import { useCreateFolder, useUpdateFolder } from '../hooks/useFolders';

export function FolderFormModal({
  visible,
  folder,
  folders,
  defaultParentId,
  onClose,
}: {
  visible: boolean;
  folder: Folder | null;
  folders: Folder[];
  defaultParentId?: string | null;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createFolder = useCreateFolder();
  const updateFolder = useUpdateFolder();

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [parentId, setParentId] = useState<string | null>(null);
  const [color, setColor] = useState<string>(PRESET_COLORS[0]);
  const [icon, setIcon] = useState<string>('folder');
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [apiError, setApiError] = useState<string | null>(null);

  const validParents = useMemo(() => {
    if (!folder) return folders;
    const excluded = getDescendantIds(folders, folder.id);
    return folders.filter((f) => !excluded.has(f.id));
  }, [folders, folder]);

  useEffect(() => {
    if (!visible) return;
    setNameError(undefined);
    setApiError(null);
    if (folder) {
      setName(folder.name);
      setDescription(folder.description ?? '');
      setParentId(folder.parentId);
      setColor(folder.color || PRESET_COLORS[0]);
      setIcon(folder.icon || 'folder');
    } else {
      setName('');
      setDescription('');
      setParentId(defaultParentId ?? null);
      setColor(PRESET_COLORS[0]);
      setIcon('folder');
    }
  }, [visible, folder, defaultParentId]);

  const isSubmitting = createFolder.isPending || updateFolder.isPending;

  async function handleSubmit() {
    if (isSubmitting) return;
    setNameError(undefined);
    setApiError(null);

    if (folder) {
      const payload = {
        name: name.trim(),
        description: description.trim() ? description.trim() : null,
        parentId,
        color,
        icon,
      };
      const parsed = updateFolderSchema.safeParse(payload);
      if (!parsed.success) {
        setNameError(parsed.error.flatten().fieldErrors.name?.[0] ?? 'Invalid folder');
        return;
      }
      try {
        await updateFolder.mutateAsync({ id: folder.id, input: parsed.data });
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to update folder');
      }
    } else {
      const payload = {
        name: name.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        parentId,
        color,
        icon,
      };
      const parsed = createFolderSchema.safeParse(payload);
      if (!parsed.success) {
        setNameError(parsed.error.flatten().fieldErrors.name?.[0] ?? 'Invalid folder');
        return;
      }
      try {
        await createFolder.mutateAsync(parsed.data);
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to create folder');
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
              {folder ? 'Edit Folder' : 'New Folder'}
            </Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {apiError ? <ErrorMessage message={apiError} /> : null}

            <TextInputField
              label="Folder Name"
              value={name}
              onChangeText={setName}
              placeholder="e.g. Computer Science"
              error={nameError}
            />

            <TextInputField
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Optional description"
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Parent Folder</Text>
              <View style={styles.chips}>
                <Pressable
                  onPress={() => setParentId(null)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: parentId === null ? palette.primary : palette.surfaceMuted,
                      borderColor: parentId === null ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '600',
                      color: parentId === null ? palette.primaryText : palette.text,
                    }}
                  >
                    None (Root)
                  </Text>
                </Pressable>
                {validParents.map((f) => {
                  const active = parentId === f.id;
                  return (
                    <Pressable
                      key={f.id}
                      onPress={() => setParentId(f.id)}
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
                        {f.name}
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

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Icon</Text>
              <View style={styles.chips}>
                {FOLDER_ICON_OPTIONS.map((opt) => {
                  const active = icon === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setIcon(opt.value)}
                      style={[
                        styles.iconChip,
                        {
                          backgroundColor: active ? palette.primary : palette.surfaceMuted,
                          borderColor: active ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <Ionicons
                        name={opt.ionicon}
                        size={16}
                        color={active ? palette.primaryText : palette.text}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <PrimaryButton
            label={folder ? 'Save Changes' : 'Create Folder'}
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
  iconChip: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
