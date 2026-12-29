import { useMutation, useQueryClient } from '@tanstack/react-query';
import { revisionKeys } from '../../revisions/services/revision.service';
import { roadmapKeys } from '../../roadmaps/services/roadmap.service';
import { taskKeys } from '../../tasks/services/task.service';
import { importExportService } from '../services/import-export.service';

export function usePreviewImport() {
  return useMutation({
    mutationFn: (file: File) => importExportService.previewImport(file),
  });
}

export function useConfirmImport() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ file, skipDuplicates }: { file: File; skipDuplicates: boolean }) =>
      importExportService.confirmImport(file, skipDuplicates),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: taskKeys.all });
      void queryClient.invalidateQueries({ queryKey: roadmapKeys.all });
      void queryClient.invalidateQueries({ queryKey: revisionKeys.all });
    },
  });
}
