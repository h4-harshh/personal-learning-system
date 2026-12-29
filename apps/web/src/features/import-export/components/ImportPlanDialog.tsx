import type {
  ExportFormat,
  ImportConfirmResult,
  ImportPreviewResult,
} from '@pls/shared-types';
import { CheckCircle2, Download, FileSpreadsheet } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { Button, Dialog } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { useConfirmImport, usePreviewImport } from '../hooks/useImportExport';
import { importExportService } from '../services/import-export.service';
import { ImportPreviewPanel } from './ImportPreviewPanel';

export interface ImportPlanDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ImportPlanDialog({ open, onClose }: ImportPlanDialogProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportConfirmResult | null>(null);

  const previewMutation = usePreviewImport();
  const confirmMutation = useConfirmImport();

  function handleClose() {
    setSelectedFile(null);
    setPreview(null);
    setSkipDuplicates(false);
    setImportError(null);
    setImportResult(null);
    onClose();
  }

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

  async function handleConfirm() {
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

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Import Learning Plan"
      description="Upload a .csv or .xlsx file to create roadmaps, topics, and tasks."
      className="max-w-3xl max-h-[90vh] overflow-y-auto"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleDownloadTemplate('csv')}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CSV Template</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleDownloadTemplate('xlsx')}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Excel Template</span>
          </Button>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
            Validate &amp; Preview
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
            className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Created {importResult.createdRoadmaps} roadmaps, {importResult.createdTopics} topics,
              and {importResult.createdTasks} tasks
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
            onConfirm={() => void handleConfirm()}
            confirmLoading={confirmMutation.isPending}
            onCancel={handleClose}
          />
        ) : null}
      </div>
    </Dialog>
  );
}
