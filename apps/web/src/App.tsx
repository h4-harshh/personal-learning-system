import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGuard } from './components/auth/AuthGuard';
import { GuestGuard } from './components/auth/GuestGuard';
import { AppShell } from './components/layout/AppShell';
import { LoadingState } from './components/ui';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegisterPage } from './pages/RegisterPage';

const CalendarPage = lazy(() =>
  import('./pages/CalendarPage').then((m) => ({ default: m.CalendarPage })),
);
const FolderTasksPage = lazy(() =>
  import('./pages/FolderTasksPage').then((m) => ({ default: m.FolderTasksPage })),
);
const FoldersPage = lazy(() =>
  import('./pages/FoldersPage').then((m) => ({ default: m.FoldersPage })),
);
const ImportExportPage = lazy(() =>
  import('./pages/ImportExportPage').then((m) => ({ default: m.ImportExportPage })),
);
const NotesPage = lazy(() =>
  import('./pages/NotesPage').then((m) => ({ default: m.NotesPage })),
);
const RevisionsPage = lazy(() =>
  import('./pages/RevisionsPage').then((m) => ({ default: m.RevisionsPage })),
);
const RoadmapDetailPage = lazy(() =>
  import('./pages/RoadmapDetailPage').then((m) => ({ default: m.RoadmapDetailPage })),
);
const RoadmapsPage = lazy(() =>
  import('./pages/RoadmapsPage').then((m) => ({ default: m.RoadmapsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const TagTasksPage = lazy(() =>
  import('./pages/TagTasksPage').then((m) => ({ default: m.TagTasksPage })),
);
const TagsPage = lazy(() =>
  import('./pages/TagsPage').then((m) => ({ default: m.TagsPage })),
);
const TasksPage = lazy(() =>
  import('./pages/TasksPage').then((m) => ({ default: m.TasksPage })),
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense
          fallback={
            <div className="flex min-h-[50vh] items-center justify-center">
              <LoadingState label="Loading page..." />
            </div>
          }
        >
          <Routes>
            <Route element={<GuestGuard />}>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
            </Route>

            <Route element={<AuthGuard />}>
              <Route element={<AppShell />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/calendar" element={<CalendarPage />} />
                <Route path="/folders" element={<FoldersPage />} />
                <Route path="/folders/:folderId" element={<FolderTasksPage />} />
                <Route path="/tags" element={<TagsPage />} />
                <Route path="/tags/:tagId" element={<TagTasksPage />} />
                <Route path="/roadmaps" element={<RoadmapsPage />} />
                <Route path="/roadmaps/:roadmapId" element={<RoadmapDetailPage />} />
                <Route path="/revisions" element={<RevisionsPage />} />
                <Route path="/notes" element={<NotesPage />} />
                <Route path="/notes/:noteId" element={<NotesPage />} />
                <Route path="/import-export" element={<ImportExportPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Route>

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
