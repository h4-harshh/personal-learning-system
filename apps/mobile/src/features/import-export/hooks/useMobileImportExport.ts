import type { ExportDataType, ExportFormat } from '@pls/shared-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { useSyncStore } from '../../offline/store/sync-store';
import { revisionKeys } from '../../revisions/hooks/useRevisions';
import { roadmapKeys } from '../../roadmaps/hooks/useRoadmaps';
import { taskKeys } from '../../tasks/hooks/useTasks';
import { saveAndShareBinaryFile } from '../services/mobile-file-service';
import {
  buildExportFilename,
  buildImportFormData,
  buildTemplateFilename,
  getMimeTypeForFormat,
  type SelectedImportFile,
} from '../utils/import-export-helpers';

function assertOnline(): void {
  if (!useSyncStore.getState().isOnline) {
    throw new NetworkRequestError(
      'Import and export require an internet connection.',
    );
  }
}

export function usePreviewImport() {
  return useMutation({
    mutationFn: async (file: SelectedImportFile) => {
      assertOnline();
      const formData = buildImportFormData(file);
      return (await apiClient.previewImport(formData)).data;
    },
  });
}

export function useConfirmImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      file,
      skipDuplicates,
    }: {
      file: SelectedImportFile;
      skipDuplicates: boolean;
    }) => {
      assertOnline();
      const formData = buildImportFormData(file);
      return (await apiClient.confirmImport(formData, skipDuplicates)).data;
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: taskKeys.all }),
        queryClient.invalidateQueries({ queryKey: roadmapKeys.all }),
        queryClient.invalidateQueries({ queryKey: revisionKeys.all }),
      ]);
    },
  });
}

export function useExportData() {
  return useMutation({
    mutationFn: async ({ type, format }: { type: ExportDataType; format: ExportFormat }) => {
      assertOnline();
      const downloaded = await apiClient.exportDataBytes(type, format);
      const filename = buildExportFilename(type, format, downloaded.filename);
      const mimeType = getMimeTypeForFormat(format);
      const saved = await saveAndShareBinaryFile({
        bytes: downloaded.bytes,
        filename,
        mimeType,
      });
      return { filename, ...saved };
    },
  });
}

export function useDownloadTemplate() {
  return useMutation({
    mutationFn: async (format: ExportFormat) => {
      assertOnline();
      const downloaded = await apiClient.downloadTemplateBytes(format);
      const filename = buildTemplateFilename(format, downloaded.filename);
      const mimeType = getMimeTypeForFormat(format);
      const saved = await saveAndShareBinaryFile({
        bytes: downloaded.bytes,
        filename,
        mimeType,
      });
      return { filename, ...saved };
    },
  });
}
