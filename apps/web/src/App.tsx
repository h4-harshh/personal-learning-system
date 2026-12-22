import { APP_CONFIG } from '@pls/config';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { useAppUiStore } from './store/app-ui';

const queryClient = new QueryClient();

function HomePage() {
  const initialized = useAppUiStore((state) => state.initialized);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <section className="max-w-lg w-full rounded-xl border border-slate-800 bg-slate-900 p-8 shadow-lg">
        <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
          {APP_CONFIG.shortName}
        </p>
        <h1 className="mt-2 text-2xl font-bold text-white">{APP_CONFIG.name}</h1>
        <p className="mt-3 text-sm text-slate-300">
          Web workspace initialized with React, Vite, TypeScript, Tailwind CSS, React Router,
          TanStack Query, and Zustand.
        </p>
        <div className="mt-6 rounded-lg bg-slate-950/70 px-4 py-3 text-xs text-slate-400">
          Status: {initialized ? 'Foundation Ready' : 'Initializing'}
        </div>
      </section>
    </main>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
