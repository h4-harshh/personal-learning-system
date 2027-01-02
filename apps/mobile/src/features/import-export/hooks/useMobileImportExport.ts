import { API_ROUTES } from '@pls/config';
import type {
  ExportDataType,
  ExportFormat,
  ImportConfirmResponse,
  ImportPreviewResponse,
} from '@pls/shared-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiClient, NetworkRequestError } from '../../../lib/api';
import { useSyncStore } from '../../offline/store/sync-store';
import { revisionKeys } from '../../revisions/hooks/useRevisions';
import { roadmapKeys } from '../../roadmaps/hooks/useRoadmaps';
import { taskKeys } from '../../tasks/hooks/useTasks';
import {
  saveAndShareBinaryFile,
  uploadImportSpreadsheet,
} from '../services/mobile-file-service';
import {
  buildExportFilename,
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
      const res = await uploadImportSpreadsheet<ImportPreviewResponse>(
        `${API_ROUTES.importExport}/import/preview`,
        file,
      );
      return res.data;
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
      const res = await uploadImportSpreadsheet<ImportConfirmResponse>(
        `${API_ROUTES.importExport}/import/confirm?skipDuplicates=${String(skipDuplicates)}`,
        file,
      );
      return res.data;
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
