import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { AppLayout } from './components/layout/AppLayout';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ApiHostingPage } from './pages/ApiHostingPage';
import { EggsPage } from './pages/EggsPage';
import { ServerDetailPage } from './pages/ServerDetailPage';
import { FileManagerPage } from './pages/FileManagerPage';
import { ConsolePage } from './pages/ConsolePage';
import { MonitoringPage } from './pages/MonitoringPage';
import { SettingsPage } from './pages/SettingsPage';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3 brutal-card px-8 py-6 rounded-xl">
          <div className="w-11 h-11 rounded-lg bg-kunyit border-2 border-tinta-900 flex items-center justify-center animate-bounce">
            <span className="font-aksara font-bold text-tinta-900 text-xl">ꦥ</span>
          </div>
          <p className="text-xs font-mono font-bold text-tinta-900">Memuat F-IaNpanel...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginPage />;
  }

  return (
    <AppLayout>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ServerDetailPage />} />
        <Route path="/bots" element={<ProjectsPage filterType="telegram_bot" />} />
        <Route path="/apis" element={<ApiHostingPage />} />
        <Route path="/eggs" element={<EggsPage />} />
        <Route path="/files" element={<FileManagerPage />} />
        <Route path="/console" element={<ConsolePage />} />
        <Route path="/monitoring" element={<MonitoringPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppLayout>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
