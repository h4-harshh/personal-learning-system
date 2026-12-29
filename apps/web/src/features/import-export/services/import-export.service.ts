import type {
  ExportDataType,
  ExportFormat,
  ImportConfirmResult,
  ImportPreviewResult,
} from '@pls/shared-types';
import { apiClient } from '../../../lib/api';

export function triggerBrowserDownload(blob: Blob, fallbackFilename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fallbackFilename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const importExportService = {
  async previewImport(file: File): Promise<ImportPreviewResult> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.previewImport(formData);
    return res.data;
  },

  async confirmImport(file: File, skipDuplicates: boolean): Promise<ImportConfirmResult> {
    const formData = new FormData();
    formData.append('file', file);
    const res = await apiClient.confirmImport(formData, skipDuplicates);
    return res.data;
  },

  async downloadTemplate(format: ExportFormat): Promise<void> {
    const { blob, filename } = await apiClient.downloadTemplate(format);
    triggerBrowserDownload(blob, filename ?? `learning-plan-template.${format}`);
  },

  async exportData(type: ExportDataType, format: ExportFormat): Promise<void> {
    const { blob, filename } = await apiClient.exportData(type, format);
    triggerBrowserDownload(blob, filename ?? `${type}-export.${format}`);
  },
};
