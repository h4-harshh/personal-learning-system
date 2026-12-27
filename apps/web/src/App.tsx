import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Calendar, FileText } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGuard } from './components/auth/AuthGuard';
import { GuestGuard } from './components/auth/GuestGuard';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { FolderTasksPage } from './pages/FolderTasksPage';
import { FoldersPage } from './pages/FoldersPage';
import { LoginPage } from './pages/LoginPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { RegisterPage } from './pages/RegisterPage';
import { RoadmapDetailPage } from './pages/RoadmapDetailPage';
import { RoadmapsPage } from './pages/RoadmapsPage';
import { SettingsPage } from './pages/SettingsPage';
import { TagTasksPage } from './pages/TagTasksPage';
import { TagsPage } from './pages/TagsPage';
import { TasksPage } from './pages/TasksPage';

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
        <Routes>
          <Route element={<GuestGuard />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
          </Route>

          <Route element={<AuthGuard />}>
            <Route element={<AppShell />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/tasks" element={<TasksPage />} />
              <Route
                path="/calendar"
                element={
                  <ModulePlaceholderPage
                    title="Calendar"
                    description="Schedule tasks, deadlines, and revision sessions."
                    icon={Calendar}
                    endpointHint="/api/v1/tasks?dueAfter=...&dueBefore=..."
                  />
                }
              />
              <Route path="/folders" element={<FoldersPage />} />
              <Route path="/folders/:folderId" element={<FolderTasksPage />} />
              <Route path="/tags" element={<TagsPage />} />
              <Route path="/tags/:tagId" element={<TagTasksPage />} />
              <Route path="/roadmaps" element={<RoadmapsPage />} />
              <Route path="/roadmaps/:roadmapId" element={<RoadmapDetailPage />} />
              <Route
                path="/notes"
                element={
                  <ModulePlaceholderPage
                    title="Notes"
                    description="Write Markdown notes linked to tasks and roadmap topics."
                    icon={FileText}
                    endpointHint="/api/v1/notes"
                  />
                }
              />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
          </Route>

          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
