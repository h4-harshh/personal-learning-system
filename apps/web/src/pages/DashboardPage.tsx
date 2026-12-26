import {
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  ListTodo,
  TrendingUp,
} from 'lucide-react';
import { PageContainer } from '../components/layout/PageContainer';
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState } from '../components/ui';
import { useAuthStore } from '../store/auth';

interface PlaceholderWidgetProps {
  title: string;
  description: string;
  icon: typeof ListTodo;
  emptyTitle: string;
  emptyDescription: string;
}

function PlaceholderWidget({
  title,
  description,
  icon: Icon,
  emptyTitle,
  emptyDescription,
}: PlaceholderWidgetProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>{title}</span>
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Badge variant="outline">Placeholder</Badge>
      </CardHeader>
      <CardContent>
        <EmptyState
          title={emptyTitle}
          description={emptyDescription}
          className="py-6"
        />
      </CardContent>
    </Card>
  );
}

export function DashboardPage() {
  const user = useAuthStore((s) => s.user);

  return (
    <PageContainer
      title={user ? `Welcome back, ${user.name}` : 'Dashboard'}
      description="Overview of your daily tasks, upcoming deadlines, learning roadmaps, and recent notes."
    >
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Today&apos;s tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">--</span>
              <Badge variant="secondary">Placeholder</Badge>
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Pending tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">--</span>
              <Badge variant="secondary">Placeholder</Badge>
            </div>
          </CardHeader>
        </Card>

        <Card>
          <CardHeader>
            <CardDescription>Completed tasks</CardDescription>
            <div className="flex items-center justify-between">
              <span className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">--</span>
              <Badge variant="secondary">Placeholder</Badge>
            </div>
          </CardHeader>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <PlaceholderWidget
          title="Today's Tasks"
          description="Tasks scheduled for today"
          icon={ListTodo}
          emptyTitle="No live task feed connected yet"
          emptyDescription="Connects to GET /api/v1/tasks in the Tasks feature milestone."
        />

        <PlaceholderWidget
          title="Upcoming Deadlines"
          description="Tasks with approaching due dates"
          icon={CalendarClock}
          emptyTitle="No deadline feed connected yet"
          emptyDescription="Connects to GET /api/v1/tasks?sortBy=dueDate in the Tasks feature milestone."
        />

        <PlaceholderWidget
          title="Pending & Completed Summary"
          description="Active workload vs completed items"
          icon={CheckCircle2}
          emptyTitle="Task metrics pending integration"
          emptyDescription="Will summarize live task statuses from MongoDB once task queries are wired."
        />

        <PlaceholderWidget
          title="Learning Progress"
          description="Active roadmaps and topic completion"
          icon={TrendingUp}
          emptyTitle="Roadmap progress pending integration"
          emptyDescription="Connects to GET /api/v1/roadmaps and /nodes in the Roadmaps milestone."
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4">
        <PlaceholderWidget
          title="Recent Notes"
          description="Latest Markdown notes linked to tasks or roadmap topics"
          icon={FileText}
          emptyTitle="Notes feed pending integration"
          emptyDescription="Connects to GET /api/v1/notes in the Notes milestone."
        />
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          Sections marked Placeholder do not use mock records and will be backed by live API queries.
        </span>
      </p>
    </PageContainer>
  );
}
