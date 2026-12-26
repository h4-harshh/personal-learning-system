import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Calendar, CheckSquare, FileText, FolderKanban, Map } from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGuard } from './components/auth/AuthGuard';
import { GuestGuard } from './components/auth/GuestGuard';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { RegisterPage } from './pages/RegisterPage';
import { SettingsPage } from './pages/SettingsPage';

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
              <Route
                path="/tasks"
                element={
                  <ModulePlaceholderPage
                    title="My Tasks"
                    description="Manage daily tasks, priorities, due dates, and recurrences."
                    icon={CheckSquare}
                    endpointHint="/api/v1/tasks"
                  />
                }
              />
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
              <Route
                path="/folders"
                element={
                  <ModulePlaceholderPage
                    title="Folders"
                    description="Organize tasks across nested folders and tags."
                    icon={FolderKanban}
                    endpointHint="/api/v1/folders"
                  />
                }
              />
              <Route
                path="/roadmaps"
                element={
                  <ModulePlaceholderPage
                    title="Learning Roadmaps"
                    description="Track structured roadmaps, topics, and linked tasks."
                    icon={Map}
                    endpointHint="/api/v1/roadmaps"
                  />
                }
              />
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
