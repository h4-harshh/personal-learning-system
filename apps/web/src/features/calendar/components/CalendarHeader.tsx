import type { Folder, Tag, TaskPriority, TaskStatus } from '@pls/shared-types';
import { ChevronLeft, ChevronRight, Plus, X } from 'lucide-react';
import { Button, Select, cn } from '../../../components/ui';

export type CalendarViewMode = 'month' | 'week' | 'day';
export type CalendarItemTypeFilter = 'all' | 'tasks' | 'revisions';

export interface CalendarHeaderProps {
  view: CalendarViewMode;
  onViewChange: (view: CalendarViewMode) => void;
  periodLabel: string;
  onPrevious: () => void;
  onNext: () => void;
  onToday: () => void;
  statusFilter: TaskStatus | '';
  onStatusFilterChange: (value: TaskStatus | '') => void;
  priorityFilter: TaskPriority | '';
  onPriorityFilterChange: (value: TaskPriority | '') => void;
  folderFilter: string;
  onFolderFilterChange: (value: string) => void;
  tagFilter: string;
  onTagFilterChange: (value: string) => void;
  itemTypeFilter: CalendarItemTypeFilter;
  onItemTypeFilterChange: (value: CalendarItemTypeFilter) => void;
  folders: Folder[];
  tags: Tag[];
  onClearFilters: () => void;
  onAddTask: () => void;
}

const VIEW_OPTIONS: { id: CalendarViewMode; label: string }[] = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
];

export function CalendarHeader({
  view,
  onViewChange,
  periodLabel,
  onPrevious,
  onNext,
  onToday,
  statusFilter,
  onStatusFilterChange,
  priorityFilter,
  onPriorityFilterChange,
  folderFilter,
  onFolderFilterChange,
  tagFilter,
  onTagFilterChange,
  itemTypeFilter,
  onItemTypeFilterChange,
  folders,
  tags,
  onClearFilters,
  onAddTask,
}: CalendarHeaderProps) {
  const hasFilters = Boolean(
    statusFilter || priorityFilter || folderFilter || tagFilter || itemTypeFilter !== 'all',
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
            <Button
              variant="ghost"
              size="icon"
              onClick={onPrevious}
              aria-label={`Previous ${view}`}
              className="h-8 w-8 rounded-r-none"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onToday}
              className="h-8 rounded-none border-x border-zinc-200 px-3 text-xs font-medium dark:border-zinc-800"
            >
              Today
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onNext}
              aria-label={`Next ${view}`}
              className="h-8 w-8 rounded-l-none"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <h3 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 sm:ml-1">
            {periodLabel}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Calendar views"
            className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100/70 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            {VIEW_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={view === option.id}
                onClick={() => onViewChange(option.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  view === option.id
                    ? 'bg-white text-zinc-900 shadow-2xs dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100',
                )}
              >
                {option.label}
              </button>
            ))}
          </div>

          <Button size="sm" onClick={onAddTask}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Add Task</span>
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="w-40">
          <Select
            aria-label="Filter calendar by status"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as TaskStatus | '')}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'todo', label: 'To Do' },
              { value: 'in_progress', label: 'In Progress' },
              { value: 'completed', label: 'Completed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
        </div>
        <div className="w-40">
          <Select
            aria-label="Filter calendar by priority"
            value={priorityFilter}
            onChange={(e) => onPriorityFilterChange(e.target.value as TaskPriority | '')}
            options={[
              { value: '', label: 'All priorities' },
              { value: 'urgent', label: 'Urgent' },
              { value: 'high', label: 'High' },
              { value: 'medium', label: 'Medium' },
              { value: 'low', label: 'Low' },
            ]}
          />
        </div>
        <div className="w-40">
          <Select
            aria-label="Filter calendar by folder"
            value={folderFilter}
            onChange={(e) => onFolderFilterChange(e.target.value)}
            options={[
              { value: '', label: 'All folders' },
              ...folders.map((f) => ({ value: f.id, label: f.name })),
            ]}
          />
        </div>
        <div className="w-40">
          <Select
            aria-label="Filter calendar by tag"
            value={tagFilter}
            onChange={(e) => onTagFilterChange(e.target.value)}
            options={[
              { value: '', label: 'All tags' },
              ...tags.map((t) => ({ value: t.id, label: `#${t.name}` })),
            ]}
          />
        </div>
        <div className="w-40">
          <Select
            aria-label="Filter calendar by item type"
            value={itemTypeFilter}
            onChange={(e) => onItemTypeFilterChange(e.target.value as CalendarItemTypeFilter)}
            options={[
              { value: 'all', label: 'Tasks & Revisions' },
              { value: 'tasks', label: 'Tasks only' },
              { value: 'revisions', label: 'Revisions only' },
            ]}
          />
        </div>
        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={onClearFilters}>
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear filters</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
