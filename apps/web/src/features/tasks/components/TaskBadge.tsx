import type { TaskPriority, TaskStatus } from '@pls/shared-types';
import { Badge, type BadgeVariant } from '../../../components/ui';

const PRIORITY_MAP: Record<TaskPriority, { label: string; variant: BadgeVariant }> = {
  urgent: { label: 'Urgent', variant: 'danger' },
  high: { label: 'High', variant: 'warning' },
  medium: { label: 'Medium', variant: 'default' },
  low: { label: 'Low', variant: 'secondary' },
};

const STATUS_MAP: Record<TaskStatus, { label: string; variant: BadgeVariant }> = {
  todo: { label: 'To Do', variant: 'secondary' },
  in_progress: { label: 'In Progress', variant: 'default' },
  completed: { label: 'Completed', variant: 'success' },
  cancelled: { label: 'Cancelled', variant: 'outline' },
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  const cfg = PRIORITY_MAP[priority];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}

export function StatusBadge({ status }: { status: TaskStatus }) {
  const cfg = STATUS_MAP[status];
  return <Badge variant={cfg.variant}>{cfg.label}</Badge>;
}
