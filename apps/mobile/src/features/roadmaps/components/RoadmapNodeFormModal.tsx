import { ApiClientError } from '@pls/api-client';
import type { RoadmapNodeStatus, RoadmapNodeTree, RoadmapNodeType } from '@pls/shared-types';
import { createRoadmapNodeSchema, updateRoadmapNodeSchema } from '@pls/shared-validation';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
  TextInputField,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { flattenRoadmapTree, getDescendantNodeIds } from '../../../utils/roadmap-helpers';
import {
  useCreateRoadmapNode,
  useMoveRoadmapNode,
  useUpdateRoadmapNode,
} from '../hooks/useRoadmaps';

const TYPE_OPTIONS: Array<{ value: RoadmapNodeType; label: string }> = [
  { value: 'section', label: 'Section' },
  { value: 'topic', label: 'Topic' },
  { value: 'subtopic', label: 'Subtopic' },
];

const STATUS_OPTIONS: Array<{ value: RoadmapNodeStatus; label: string }> = [
  { value: 'not_started', label: 'Not started' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'skipped', label: 'Skipped' },
];

export function RoadmapNodeFormModal({
  visible,
  roadmapId,
  node,
  tree,
  defaultParentId,
  onClose,
}: {
  visible: boolean;
  roadmapId: string;
  node: RoadmapNodeTree | null;
  tree: RoadmapNodeTree[];
  defaultParentId?: string | null;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createNode = useCreateRoadmapNode(roadmapId);
  const updateNode = useUpdateRoadmapNode(roadmapId);
  const moveNode = useMoveRoadmapNode(roadmapId);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState<RoadmapNodeType>('topic');
  const [status, setStatus] = useState<RoadmapNodeStatus>('not_started');
  const [parentId, setParentId] = useState<string | null>(null);
  const [estimatedMinutes, setEstimatedMinutes] = useState('');
  const [titleError, setTitleError] = useState<string | undefined>(undefined);
  const [apiError, setApiError] = useState<string | null>(null);

  const validParents = useMemo(() => {
    const flat = flattenRoadmapTree(tree);
    if (!node) return flat;
    const excluded = getDescendantNodeIds(tree, node.id);
    return flat.filter(({ node: n }) => !excluded.has(n.id));
  }, [tree, node]);

  useEffect(() => {
    if (!visible) return;
    setTitleError(undefined);
    setApiError(null);
    if (node) {
      setTitle(node.title);
      setDescription(node.description ?? '');
      setType(node.type);
      setStatus(node.status);
      setParentId(node.parentId);
      setEstimatedMinutes(
        node.estimatedDurationMinutes !== null ? String(node.estimatedDurationMinutes) : '',
      );
    } else {
      setTitle('');
      setDescription('');
      setType(defaultParentId ? 'subtopic' : 'section');
      setStatus('not_started');
      setParentId(defaultParentId ?? null);
      setEstimatedMinutes('');
    }
  }, [visible, node, defaultParentId]);

  const isSubmitting = createNode.isPending || updateNode.isPending || moveNode.isPending;

  async function handleSubmit() {
    if (isSubmitting) return;
    setTitleError(undefined);
    setApiError(null);

    const trimmedEst = estimatedMinutes.trim();
    const parsedEst = trimmedEst ? Number(trimmedEst) : null;
    if (trimmedEst && (!Number.isInteger(parsedEst) || (parsedEst ?? 0) < 0)) {
      setTitleError('Estimated minutes must be a non-negative integer');
      return;
    }

    if (node) {
      const payload = {
        title: title.trim(),
        description: description.trim() ? description.trim() : null,
        type,
        status,
        estimatedDurationMinutes: parsedEst,
      };
      const parsed = updateRoadmapNodeSchema.safeParse(payload);
      if (!parsed.success) {
        setTitleError(parsed.error.flatten().fieldErrors.title?.[0] ?? 'Invalid topic');
        return;
      }
      try {
        await updateNode.mutateAsync({ nodeId: node.id, input: parsed.data });
        if (parentId !== node.parentId) {
          await moveNode.mutateAsync({
            nodeId: node.id,
            input: { parentId, position: 0 },
          });
        }
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to update topic');
      }
    } else {
      const payload = {
        title: title.trim(),
        ...(description.trim() ? { description: description.trim() } : {}),
        parentId,
        type,
        status,
        estimatedDurationMinutes: parsedEst,
      };
      const parsed = createRoadmapNodeSchema.safeParse(payload);
      if (!parsed.success) {
        setTitleError(parsed.error.flatten().fieldErrors.title?.[0] ?? 'Invalid topic');
        return;
      }
      try {
        await createNode.mutateAsync(parsed.data);
        onClose();
      } catch (err) {
        setApiError(err instanceof ApiClientError ? err.message : 'Failed to create topic');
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
              {node ? 'Edit Topic' : 'New Topic'}
            </Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {apiError ? <ErrorMessage message={apiError} /> : null}

            <TextInputField
              label="Topic Title"
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. HTTP & TLS"
              error={titleError}
            />

            <TextInputField
              label="Description"
              value={description}
              onChangeText={setDescription}
              placeholder="Optional summary"
              multiline
              numberOfLines={3}
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Type</Text>
              <View style={styles.chips}>
                {TYPE_OPTIONS.map((opt) => {
                  const active = type === opt.value;
                  return (
                    <Pressable
                      key={opt.value}
                      onPress={() => setType(opt.value)}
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

            <TextInputField
              label="Estimated Duration (minutes)"
              value={estimatedMinutes}
              onChangeText={setEstimatedMinutes}
              placeholder="e.g. 30"
              keyboardType="number-pad"
            />

            <View style={styles.group}>
              <Text style={[styles.label, { color: palette.text }]}>Parent Topic</Text>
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
                {validParents.map(({ node: p, depth }) => {
                  const active = parentId === p.id;
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => setParentId(p.id)}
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
                        {depth > 0 ? `${'› '.repeat(Math.min(depth, 3))}` : ''}
                        {p.title}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <PrimaryButton
            label={node ? 'Save Changes' : 'Add Topic'}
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
    maxHeight: '90%',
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
});
