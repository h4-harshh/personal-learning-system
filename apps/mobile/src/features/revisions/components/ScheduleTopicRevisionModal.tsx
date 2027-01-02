import { ApiClientError } from '@pls/api-client';
import { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import {
  DatePickerField,
  ErrorMessage,
  PrimaryButton,
  SecondaryButton,
} from '../../../components/ui';
import { useMobileTheme } from '../../../theme/colors';
import { useCreateRevisionSchedule } from '../hooks/useRevisions';
import { buildTopicRevisionSchedulePayload } from '../utils/revision-helpers';

export function ScheduleTopicRevisionModal({
  visible,
  roadmapNodeId,
  topicTitle,
  hasActiveRevision,
  isOnline,
  onScheduled,
  onClose,
}: {
  visible: boolean;
  roadmapNodeId: string;
  topicTitle: string;
  hasActiveRevision: boolean;
  isOnline: boolean;
  onScheduled?: () => void;
  onClose: () => void;
}) {
  const { palette } = useMobileTheme();
  const createRevision = useCreateRevisionSchedule();

  const [startDate, setStartDate] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setStartDate(null);
    setFormError(null);
  }, [visible]);

  async function handleSchedule() {
    if (createRevision.isPending) return;
    setFormError(null);

    if (hasActiveRevision) {
      setFormError('An active revision schedule already exists for this topic.');
      return;
    }

    if (!isOnline) {
      setFormError('Scheduling a revision requires an internet connection.');
      return;
    }

    const payload = buildTopicRevisionSchedulePayload(roadmapNodeId, startDate);
    if (!payload.ok) {
      setFormError(payload.error);
      return;
    }

    try {
      await createRevision.mutateAsync(payload.data);
      onScheduled?.();
      onClose();
    } catch (err) {
      setFormError(
        err instanceof ApiClientError ? err.message : 'Failed to schedule revision.',
      );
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
            <Text style={[styles.heading, { color: palette.text }]}>Schedule Revision</Text>
            <SecondaryButton label="Close" onPress={onClose} style={styles.closeBtn} />
          </View>

          <Text style={[styles.topicLabel, { color: palette.textMuted }]} numberOfLines={2}>
            Topic: {topicTitle}
          </Text>

          {!isOnline ? (
            <View
              style={[
                styles.banner,
                { borderColor: palette.dangerBorder, backgroundColor: palette.dangerBg },
              ]}
            >
              <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '600' }}>
                Offline: Scheduling a new revision requires an internet connection.
              </Text>
            </View>
          ) : null}

          {hasActiveRevision ? (
            <View
              style={[
                styles.banner,
                { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Text style={{ color: palette.textMuted, fontSize: 12, fontWeight: '600' }}>
                This topic already has an active pending revision schedule.
              </Text>
            </View>
          ) : null}

          {formError ? <ErrorMessage message={formError} /> : null}

          <DatePickerField
            label="Start Date (Optional)"
            valueIso={startDate}
            onChangeIso={setStartDate}
          />

          <Text style={[styles.hint, { color: palette.textMuted }]}>
            Creates spaced-repetition Revision 1 using your configured intervals.
          </Text>

          <View style={styles.footer}>
            <SecondaryButton label="Cancel" onPress={onClose} style={styles.footerBtn} />
            <PrimaryButton
              label={createRevision.isPending ? 'Scheduling...' : 'Schedule'}
              onPress={() => void handleSchedule()}
              disabled={createRevision.isPending || hasActiveRevision}
              style={styles.footerBtn}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modal: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heading: {
    fontSize: 17,
    fontWeight: '700',
  },
  closeBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
  },
  topicLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  banner: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  hint: {
    fontSize: 12,
    lineHeight: 17,
  },
  footer: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 4,
  },
  footerBtn: {
    flex: 1,
  },
});
