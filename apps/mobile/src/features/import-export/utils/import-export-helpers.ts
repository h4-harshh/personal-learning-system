import type { ExportDataType, ExportFormat, ImportPreviewResult } from '@pls/shared-types';

export const MAX_IMPORT_FILE_BYTES = 2 * 1024 * 1024;

export interface SelectedImportFile {
  uri: string;
  name: string;
  size?: number | null;
  mimeType?: string | null;
}

export function getMimeTypeForFormat(format: ExportFormat): string {
  return format === 'xlsx'
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'text/csv';
}

export function inferImportMimeType(filename: string): string {
  return filename.trim().toLowerCase().endsWith('.xlsx')
    ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    : 'text/csv';
}

export function validateSelectedImportFile(file: {
  name: string;
  size?: number | null;
}): string | null {
  const lower = file.name.trim().toLowerCase();
  if (!lower.endsWith('.csv') && !lower.endsWith('.xlsx')) {
    return 'Please select a .csv or .xlsx spreadsheet file.';
  }
  if (typeof file.size === 'number' && file.size > MAX_IMPORT_FILE_BYTES) {
    return 'File exceeds the 2 MB maximum import size.';
  }
  if (typeof file.size === 'number' && file.size === 0) {
    return 'Selected file is empty.';
  }
  return null;
}

export function buildImportFormData(file: SelectedImportFile): FormData {
  const formData = new FormData();
  const part = {
    uri: file.uri,
    name: file.name,
    type: file.mimeType || inferImportMimeType(file.name),
  };
  formData.append('file', part as unknown as Blob);
  return formData;
}

export function sanitizeFilename(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function buildExportFilename(
  type: ExportDataType,
  format: ExportFormat,
  serverFilename?: string | null,
  now = new Date(),
): string {
  if (serverFilename && serverFilename.trim().length > 0) {
    return sanitizeFilename(serverFilename.trim());
  }
  const yyyy = now.getUTCFullYear();
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(now.getUTCDate()).padStart(2, '0');
  return `${type}-export-${yyyy}-${mm}-${dd}.${format}`;
}

export function buildTemplateFilename(
  format: ExportFormat,
  serverFilename?: string | null,
): string {
  if (serverFilename && serverFilename.trim().length > 0) {
    return sanitizeFilename(serverFilename.trim());
  }
  return `learning-plan-template.${format}`;
}

export function summarizeImportPreview(preview: ImportPreviewResult): {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateCount: number;
} {
  const invalidRowNumbers = new Set(preview.errors.map((e) => e.row));
  const invalidRows = invalidRowNumbers.size;
  const validRows = Math.max(0, preview.totalRows - invalidRows);
  return {
    totalRows: preview.totalRows,
    validRows,
    invalidRows,
    duplicateCount: preview.summary.duplicateCount,
  };
}
