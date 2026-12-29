import type { ImportPreviewResult } from '@pls/shared-types';
import { AlertTriangle } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';

export interface ImportPreviewPanelProps {
  preview: ImportPreviewResult;
  skipDuplicates: boolean;
  onSkipDuplicatesChange: (checked: boolean) => void;
  onConfirm: () => void;
  confirmLoading?: boolean;
  onCancel?: () => void;
}

export function ImportPreviewPanel({
  preview,
  skipDuplicates,
  onSkipDuplicatesChange,
  onConfirm,
  confirmLoading = false,
  onCancel,
}: ImportPreviewPanelProps) {
  const hasDuplicates = preview.duplicates.length > 0;
  const canConfirm = preview.valid && (!hasDuplicates || skipDuplicates) && !confirmLoading;

  return (
    <div className="space-y-4 rounded-xl border border-zinc-200/80 p-4 dark:border-zinc-800/80">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant={preview.valid ? 'success' : 'danger'}>
          {preview.valid ? 'Validation Passed' : `${preview.errors.length} Validation Errors`}
        </Badge>
        <Badge variant="secondary">{preview.summary.roadmapsToCreate} roadmaps</Badge>
        <Badge variant="secondary">{preview.summary.topicsToCreate} topics</Badge>
        <Badge variant="secondary">{preview.summary.tasksToCreate} tasks</Badge>
        {hasDuplicates ? (
          <Badge variant="warning">{preview.duplicates.length} duplicates</Badge>
        ) : null}
      </div>

      {preview.errors.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-red-600 dark:text-red-400">
            Fix these errors before importing:
          </p>
          <ul className="max-h-48 space-y-1 overflow-y-auto text-xs text-red-700 dark:text-red-300">
            {preview.errors.map((err, idx) => (
              <li key={`${err.row}-${err.column}-${idx}`}>
                Row {err.row} ({err.column}): {err.message}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {hasDuplicates ? (
        <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs dark:border-amber-500/30 dark:bg-amber-500/10">
          <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Duplicate or existing records detected</span>
          </div>
          <ul className="max-h-32 space-y-1 overflow-y-auto text-amber-700 dark:text-amber-200">
            {preview.duplicates.map((dup, idx) => (
              <li key={`${dup.row}-${idx}`}>
                Row {dup.row}: {dup.message}
              </li>
            ))}
          </ul>
          <label className="flex items-center gap-2 pt-1 font-medium text-amber-900 dark:text-amber-100 cursor-pointer">
            <input
              type="checkbox"
              checked={skipDuplicates}
              onChange={(e) => onSkipDuplicatesChange(e.target.checked)}
            />
            <span>Skip duplicate / existing rows (never overwrite existing data)</span>
          </label>
        </div>
      ) : null}

      {preview.rows.length > 0 ? (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-zinc-200 text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                <th className="py-1.5 pr-3">Row</th>
                <th className="py-1.5 pr-3">Roadmap</th>
                <th className="py-1.5 pr-3">Topic Path</th>
                <th className="py-1.5 pr-3">Task / Node</th>
                <th className="py-1.5 pr-3">Priority</th>
                <th className="py-1.5 pr-3">Status</th>
                <th className="py-1.5">Due Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/70">
              {preview.rows.slice(0, 20).map((row) => (
                <tr key={row.row}>
                  <td className="py-1.5 pr-3 text-zinc-500">{row.row}</td>
                  <td className="py-1.5 pr-3">{row.roadmap ?? '—'}</td>
                  <td className="py-1.5 pr-3">
                    {row.nodeTitle
                      ? `${row.nodeType ?? 'topic'}: ${row.nodeTitle}`
                      : [row.section, row.topic, row.subtopic].filter(Boolean).join(' / ') || '—'}
                  </td>
                  <td className="py-1.5 pr-3 font-medium">{row.taskTitle}</td>
                  <td className="py-1.5 pr-3">{row.priority}</td>
                  <td className="py-1.5 pr-3">{row.nodeStatus ?? row.status}</td>
                  <td className="py-1.5">{row.dueDate ? row.dueDate.slice(0, 10) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {preview.rows.length > 20 ? (
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              Showing first 20 of {preview.rows.length} rows.
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="flex justify-end gap-2">
        {onCancel ? (
          <Button variant="outline" size="sm" onClick={onCancel}>
            Close
          </Button>
        ) : null}
        <Button size="sm" disabled={!canConfirm} loading={confirmLoading} onClick={onConfirm}>
          Confirm Import
        </Button>
      </div>
    </div>
  );
}
