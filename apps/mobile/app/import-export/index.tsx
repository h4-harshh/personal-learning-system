import { ApiClientError } from '@pls/api-client';
import type {
  ExportDataType,
  ExportFormat,
  ImportConfirmResult,
  ImportPreviewResult,
} from '@pls/shared-types';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import {
  AppHeader,
  Card,
  ErrorMessage,
  PrimaryButton,
  ScreenContainer,
  SecondaryButton,
} from '../../src/components/ui';
import {
  useConfirmImport,
  useDownloadTemplate,
  useExportData,
  usePreviewImport,
} from '../../src/features/import-export/hooks/useMobileImportExport';
import { pickImportSpreadsheetFile } from '../../src/features/import-export/services/mobile-file-service';
import {
  summarizeImportPreview,
  type SelectedImportFile,
} from '../../src/features/import-export/utils/import-export-helpers';
import { NetworkRequestError } from '../../src/lib/api';
import { useSyncStore } from '../../src/features/offline/store/sync-store';
import { useMobileTheme } from '../../src/theme/colors';

const EXPORT_TYPES: Array<{ value: ExportDataType; label: string }> = [
  { value: 'tasks', label: 'Tasks' },
  { value: 'roadmaps', label: 'Roadmaps' },
  { value: 'notes', label: 'Notes' },
  { value: 'revisions', label: 'Revisions' },
];

const EXPORT_FORMATS: Array<{ value: ExportFormat; label: string }> = [
  { value: 'csv', label: 'CSV (.csv)' },
  { value: 'xlsx', label: 'Excel (.xlsx)' },
];

function getFriendlyError(err: unknown, fallback: string): string {
  if (err instanceof ApiClientError || err instanceof NetworkRequestError) {
    return err.message;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export default function ImportExportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ section?: string }>();
  const { palette } = useMobileTheme();
  const isOnline = useSyncStore((s) => s.isOnline);
  const focusImport = params.section === 'import';

  // Import state
  const [selectedFile, setSelectedFile] = useState<SelectedImportFile | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportConfirmResult | null>(null);
  const [templateMsg, setTemplateMsg] = useState<string | null>(null);

  // Export state
  const [exportType, setExportType] = useState<ExportDataType>('tasks');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('csv');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  const previewMutation = usePreviewImport();
  const confirmMutation = useConfirmImport();
  const exportMutation = useExportData();
  const templateMutation = useDownloadTemplate();

  const previewStats = useMemo(
    () => (preview ? summarizeImportPreview(preview) : null),
    [preview],
  );

  async function handlePickFile() {
    setImportError(null);
    setImportResult(null);
    setPreview(null);
    setSkipDuplicates(false);
    try {
      const picked = await pickImportSpreadsheetFile();
      if (!picked.ok) {
        setImportError(picked.error);
        return;
      }
      if (picked.file) {
        setSelectedFile(picked.file);
      }
    } catch (err) {
      setImportError(getFriendlyError(err, 'Unable to open file picker.'));
    }
  }

  async function handlePreview() {
    if (!selectedFile || previewMutation.isPending) return;
    setImportError(null);
    setImportResult(null);
    try {
      const result = await previewMutation.mutateAsync(selectedFile);
      setPreview(result);
    } catch (err) {
      setImportError(getFriendlyError(err, 'Failed to validate import file.'));
    }
  }

  async function handleConfirmImport() {
    if (!selectedFile || !preview || !preview.valid || confirmMutation.isPending) return;
    setImportError(null);
    try {
      const result = await confirmMutation.mutateAsync({
        file: selectedFile,
        skipDuplicates,
      });
      setImportResult(result);
      setPreview(null);
      setSelectedFile(null);
    } catch (err) {
      setImportError(getFriendlyError(err, 'Failed to import learning plan.'));
    }
  }

  function handleCancelPreview() {
    setPreview(null);
    setSelectedFile(null);
    setSkipDuplicates(false);
    setImportError(null);
  }

  async function handleDownloadTemplate(format: ExportFormat) {
    if (templateMutation.isPending) return;
    setImportError(null);
    setTemplateMsg(null);
    try {
      const res = await templateMutation.mutateAsync(format);
      setTemplateMsg(`Saved ${res.filename}${res.shared ? ' and opened share sheet.' : '.'}`);
    } catch (err) {
      setImportError(getFriendlyError(err, 'Failed to download template.'));
    }
  }

  async function handleExport() {
    if (exportMutation.isPending) return;
    setExportError(null);
    setExportSuccess(null);
    try {
      const res = await exportMutation.mutateAsync({ type: exportType, format: exportFormat });
      setExportSuccess(
        `Exported ${res.filename}${res.shared ? ' and opened share sheet.' : ' to cache.'}`,
      );
    } catch (err) {
      setExportError(getFriendlyError(err, 'Failed to export data.'));
    }
  }

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title={focusImport ? 'Import Learning Plan' : 'Import & Export'}
        subtitle="CSV and Excel learning plans & backups"
        onBack={() => router.back()}
      />

      <View style={styles.body}>
        {!isOnline ? (
          <View
            style={[
              styles.offlineBanner,
              { borderColor: palette.dangerBorder, backgroundColor: palette.dangerBg },
            ]}
          >
            <Text style={{ color: palette.danger, fontSize: 13, fontWeight: '600' }}>
              Offline: Import and export require an internet connection. Your cached data and
              pending offline sync queue remain safe.
            </Text>
          </View>
        ) : null}

        {/* Import Learning Plan */}
        <Card>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>
            Import Learning Plan
          </Text>
          <Text style={[styles.description, { color: palette.textMuted }]}>
            Upload a .csv or .xlsx learning plan to create Roadmaps, Topics, and Tasks (max 2 MB).
            Notes import is not supported by the backend.
          </Text>

          <View style={styles.rowBtns}>
            <SecondaryButton
              label={templateMutation.isPending ? 'Downloading...' : 'CSV Template'}
              disabled={!isOnline || templateMutation.isPending}
              onPress={() => void handleDownloadTemplate('csv')}
              style={styles.flexBtn}
            />
            <SecondaryButton
              label={templateMutation.isPending ? 'Downloading...' : 'Excel Template'}
              disabled={!isOnline || templateMutation.isPending}
              onPress={() => void handleDownloadTemplate('xlsx')}
              style={styles.flexBtn}
            />
          </View>

          {templateMsg ? (
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
              {templateMsg}
            </Text>
          ) : null}

          <SecondaryButton
            label={selectedFile ? `File: ${selectedFile.name}` : 'Select CSV / Excel File'}
            disabled={!isOnline}
            onPress={() => void handlePickFile()}
          />

          {selectedFile ? (
            <View style={styles.rowBtns}>
              <PrimaryButton
                label={previewMutation.isPending ? 'Validating...' : 'Validate & Preview'}
                disabled={!isOnline || previewMutation.isPending}
                onPress={() => void handlePreview()}
                style={styles.flexBtn}
              />
              <SecondaryButton
                label="Clear"
                onPress={handleCancelPreview}
                style={styles.clearBtn}
              />
            </View>
          ) : null}

          {importError ? <ErrorMessage message={importError} /> : null}

          {preview && previewStats ? (
            <View
              style={[
                styles.previewBox,
                { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Text style={[styles.previewTitle, { color: palette.text }]}>
                Import Preview ({preview.valid ? 'Ready' : 'Has Validation Errors'})
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                Total rows: {previewStats.totalRows} · Valid: {previewStats.validRows} · Invalid:{' '}
                {previewStats.invalidRows} · Duplicates: {previewStats.duplicateCount}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                Will create: {preview.summary.roadmapsToCreate} roadmaps,{' '}
                {preview.summary.topicsToCreate} topics, {preview.summary.tasksToCreate} tasks
              </Text>

              {preview.errors.length > 0 ? (
                <View style={styles.errorList}>
                  <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '700' }}>
                    Validation Errors ({preview.errors.length})
                  </Text>
                  {preview.errors.slice(0, 10).map((err, idx) => (
                    <Text
                      key={`${err.row}-${err.column}-${idx}`}
                      style={{ color: palette.danger, fontSize: 12 }}
                    >
                      Row {err.row} ({err.column}): {err.message}
                    </Text>
                  ))}
                  {preview.errors.length > 10 ? (
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                      +{preview.errors.length - 10} more errors
                    </Text>
                  ) : null}
                </View>
              ) : null}

              {preview.duplicates.length > 0 ? (
                <View style={styles.dupSection}>
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>
                    Duplicates ({preview.duplicates.length})
                  </Text>
                  {preview.duplicates.slice(0, 5).map((dup, idx) => (
                    <Text
                      key={`${dup.row}-${dup.title}-${idx}`}
                      style={{ color: palette.textMuted, fontSize: 12 }}
                    >
                      Row {dup.row}: {dup.message}
                    </Text>
                  ))}
                  <View style={styles.switchRow}>
                    <Text style={{ color: palette.text, fontSize: 13, flex: 1 }}>
                      Skip duplicate rows
                    </Text>
                    <Switch value={skipDuplicates} onValueChange={setSkipDuplicates} />
                  </View>
                </View>
              ) : null}

              <View style={styles.rowBtns}>
                <SecondaryButton
                  label="Cancel"
                  onPress={handleCancelPreview}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  label={confirmMutation.isPending ? 'Importing...' : 'Confirm Import'}
                  disabled={!isOnline || !preview.valid || confirmMutation.isPending}
                  onPress={() => void handleConfirmImport()}
                  style={styles.flexBtn}
                />
              </View>
            </View>
          ) : null}

          {importResult ? (
            <View
              style={[
                styles.successBox,
                { borderColor: palette.primary, backgroundColor: palette.surfaceMuted },
              ]}
            >
              <Text style={{ color: palette.primary, fontSize: 13, fontWeight: '700' }}>
                Import Complete
              </Text>
              <Text style={{ color: palette.text, fontSize: 12 }}>
                Created {importResult.createdRoadmaps} roadmaps, {importResult.createdTopics} topics,{' '}
                {importResult.createdTasks} tasks (skipped {importResult.skippedDuplicates}{' '}
                duplicates).
              </Text>
            </View>
          ) : null}
        </Card>

        {/* Export Data */}
        <Card>
          <Text style={[styles.sectionTitle, { color: palette.text }]}>Export Data</Text>
          <Text style={[styles.description, { color: palette.textMuted }]}>
            Download your Tasks, Roadmaps, Notes, or Revisions as CSV or Excel and share or save
            from Android.
          </Text>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>Resource Type</Text>
          <View style={styles.chips}>
            {EXPORT_TYPES.map((opt) => {
              const active = exportType === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setExportType(opt.value)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? palette.primary : palette.border,
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.primaryText : palette.text,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.subLabel, { color: palette.textMuted }]}>Format</Text>
          <View style={styles.chips}>
            {EXPORT_FORMATS.map((opt) => {
              const active = exportFormat === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  onPress={() => setExportFormat(opt.value)}
                  style={[
                    styles.chip,
                    {
                      borderColor: active ? palette.primary : palette.border,
                      backgroundColor: active ? palette.primary : palette.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.primaryText : palette.text,
                      fontSize: 12,
                      fontWeight: '600',
                    }}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {exportError ? <ErrorMessage message={exportError} /> : null}
          {exportSuccess ? (
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '600' }}>
              {exportSuccess}
            </Text>
          ) : null}

          <PrimaryButton
            label={exportMutation.isPending ? 'Exporting...' : 'Export & Share'}
            disabled={!isOnline || exportMutation.isPending}
            onPress={() => void handleExport()}
          />
        </Card>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  body: { gap: 14, paddingBottom: 28 },
  offlineBanner: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  description: { fontSize: 13, lineHeight: 19 },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  rowBtns: { flexDirection: 'row', gap: 10 },
  flexBtn: { flex: 1 },
  clearBtn: { paddingHorizontal: 14 },
  previewBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  previewTitle: { fontSize: 14, fontWeight: '700' },
  errorList: { gap: 4 },
  dupSection: { gap: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  successBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
});
