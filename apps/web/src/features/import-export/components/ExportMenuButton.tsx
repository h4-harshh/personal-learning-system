import type { ExportDataType, ExportFormat } from '@pls/shared-types';
import { Download, FileSpreadsheet, X } from 'lucide-react';
import { useState } from 'react';
import { Button, DropdownMenu } from '../../../components/ui';
import { getErrorMessage } from '../../../lib/error';
import { importExportService } from '../services/import-export.service';

export interface ExportMenuButtonProps {
  dataType: ExportDataType;
  label?: string;
}

export function ExportMenuButton({ dataType, label = 'Export' }: ExportMenuButtonProps) {
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  async function handleExport(format: ExportFormat) {
    setExportError(null);
    setExporting(true);
    try {
      await importExportService.exportData(dataType, format);
    } catch (err) {
      setExportError(getErrorMessage(err, 'Failed to export data'));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-end gap-1">
      <DropdownMenu
        trigger={
          <Button variant="outline" size="sm" loading={exporting} aria-label={`${label} ${dataType}`}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{label}</span>
          </Button>
        }
        items={[
          {
            id: 'csv',
            label: 'Export CSV (.csv)',
            icon: <Download className="h-3.5 w-3.5" />,
            onSelect: () => void handleExport('csv'),
          },
          {
            id: 'xlsx',
            label: 'Export Excel (.xlsx)',
            icon: <FileSpreadsheet className="h-3.5 w-3.5" />,
            onSelect: () => void handleExport('xlsx'),
          },
        ]}
      />
      {exportError ? (
        <div
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-red-50 px-2 py-1 text-[11px] font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-300"
        >
          <span>{exportError}</span>
          <button
            type="button"
            onClick={() => setExportError(null)}
            aria-label="Dismiss export error"
            className="rounded p-0.5 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
