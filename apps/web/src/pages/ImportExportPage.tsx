import type {
  ExportDataType,
  ExportFormat,
  ImportConfirmResult,
  ImportPreviewResult,
} from '@pls/shared-types';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { PageContainer } from '../components/layout/PageContainer';
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Select,
} from '../components/ui';
import { ImportPreviewPanel } from '../features/import-export/components/ImportPreviewPanel';
import {
  useConfirmImport,
  usePreviewImport,
} from '../features/import-export/hooks/useImportExport';
import { importExportService } from '../features/import-export/services/import-export.service';
import { getErrorMessage } from '../lib/error';

export function ImportExportPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportConfirmResult | null>(null);

  const [exportType, setExportType] = useState<ExportDataType>('tasks');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('csv');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const previewMutation = usePreviewImport();
  const confirmMutation = useConfirmImport();

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
    setPreview(null);
    setImportError(null);
    setImportResult(null);
    setSkipDuplicates(false);
  }

  async function handlePreview() {
    if (!selectedFile) return;
    setImportError(null);
    setImportResult(null);
    try {
      const result = await previewMutation.mutateAsync(selectedFile);
      setPreview(result);
    } catch (err) {
      setImportError(getErrorMessage(err, 'Failed to validate import file'));
    }
  }

  async function handleConfirmImport() {
    if (!selectedFile || !preview || !preview.valid) return;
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
      setImportError(getErrorMessage(err, 'Failed to import learning plan'));
    }
  }

  async function handleDownloadTemplate(format: ExportFormat) {
    setImportError(null);
    try {
      await importExportService.downloadTemplate(format);
    } catch (err) {
      setImportError(getErrorMessage(err, 'Failed to download template'));
    }
  }

  async function handleExport() {
    setExportError(null);
    setExporting(true);
    try {
      await importExportService.exportData(exportType, exportFormat);
    } catch (err) {
      setExportError(getErrorMessage(err, 'Failed to export data'));
    } finally {
      setExporting(false);
    }
  }

  return (
    <PageContainer
      title="Import & Export"
      description="Upload a CSV or Excel learning plan to create roadmaps and tasks, or export your workspace data."
    >
      <div className="space-y-6">
        {/* Import Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Upload className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Import Learning Plan</span>
            </CardTitle>
            <CardDescription>
              Upload a .csv or .xlsx file (max 2 MB, 500 rows) to create roadmaps, topics, subtopics, and tasks.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownloadTemplate('csv')}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download CSV Template</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownloadTemplate('xlsx')}
              >
                <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download Excel Template</span>
              </Button>
            </div>

            <div className="rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-3 text-xs text-zinc-600 dark:border-zinc-800/80 dark:bg-zinc-900/50 dark:text-zinc-400">
              <p className="font-medium text-zinc-800 dark:text-zinc-200">Supported columns</p>
              <p className="mt-1">
                <code>roadmap</code>, <code>section</code>, <code>topic</code>, <code>subtopic</code>,{' '}
                <code>taskTitle</code> (required), <code>description</code>, <code>priority</code>{' '}
                (low/medium/high/urgent), <code>status</code> (todo/in_progress/completed/cancelled),{' '}
                <code>dueDate</code> (YYYY-MM-DD), <code>estimatedMinutes</code>.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="file"
                accept=".csv,.xlsx"
                aria-label="Upload learning plan file"
                onChange={handleFileChange}
                className="block w-full text-xs text-zinc-600 file:mr-3 file:rounded-md file:border file:border-zinc-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-700 hover:file:bg-zinc-50 dark:text-zinc-300 dark:file:border-zinc-700 dark:file:bg-zinc-900 dark:file:text-zinc-200"
              />
              <Button
                size="sm"
                disabled={!selectedFile}
                loading={previewMutation.isPending}
                onClick={() => void handlePreview()}
                className="shrink-0"
              >
                Validate & Preview
              </Button>
            </div>

            {importError ? (
              <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                {importError}
              </p>
            ) : null}

            {importResult ? (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Import complete: created {importResult.createdRoadmaps} roadmaps,{' '}
                  {importResult.createdTopics} topics, and {importResult.createdTasks} tasks
                  {importResult.skippedDuplicates > 0
                    ? ` (${importResult.skippedDuplicates} duplicates skipped)`
                    : ''}
                  .
                </span>
              </div>
            ) : null}

            {preview ? (
              <ImportPreviewPanel
                preview={preview}
                skipDuplicates={skipDuplicates}
                onSkipDuplicatesChange={setSkipDuplicates}
                onConfirm={() => void handleConfirmImport()}
                confirmLoading={confirmMutation.isPending}
              />
            ) : null}
          </CardContent>
        </Card>

        {/* Export Section */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Download className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              <span>Export Workspace Data</span>
            </CardTitle>
            <CardDescription>
              Download your tasks, roadmaps, notes, or revision history as CSV or Excel. Note: only the Learning Plan template format is re-importable; entity exports are read-only snapshots.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Data to Export"
                value={exportType}
                onChange={(e) => setExportType(e.target.value as ExportDataType)}
                options={[
                  { value: 'tasks', label: 'Tasks' },
                  { value: 'roadmaps', label: 'Roadmaps & Topics' },
                  { value: 'notes', label: 'Notes' },
                  { value: 'revisions', label: 'Revisions & History' },
                ]}
              />
              <Select
                label="File Format"
                value={exportFormat}
                onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
                options={[
                  { value: 'csv', label: 'CSV (.csv)' },
                  { value: 'xlsx', label: 'Excel (.xlsx)' },
                ]}
              />
            </div>

            {exportError ? (
              <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                {exportError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button size="sm" loading={exporting} onClick={() => void handleExport()}>
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Export {exportFormat.toUpperCase()}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
