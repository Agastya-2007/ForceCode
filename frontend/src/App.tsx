import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ObsidianBackground } from './components/ObsidianBackground';
import { LocalDataMigrationModal } from './components/LocalDataMigrationModal';
import { useTheme } from './hooks/useTheme';
import { AuthProvider } from './hooks/useAuth';
import { ActiveHandleProvider } from './hooks/useActiveHandle';
import { ProblemsPage } from './features/problems/ProblemsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { StudyPlansPage } from './features/studyPlans/StudyPlansPage';
import { BookmarksPage } from './features/bookmarks/BookmarksPage';
import { RevisionPage } from './features/revision/RevisionPage';
import { WorkspacePage } from './features/workspace/WorkspacePage';

export function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const isWorkspace = pathname.startsWith('/workspace');

  return (
    <AuthProvider>
      <ActiveHandleProvider>
        <div className="relative flex min-h-screen flex-col">
          <ObsidianBackground subtle={isWorkspace} />
          <div className="relative z-10 flex min-h-screen flex-col">
            <Navbar theme={theme} onToggleTheme={toggleTheme} compact={isWorkspace} />
            <main className="flex-1">
              <Routes>
                <Route path="/" element={<ProblemsPage theme={theme} />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/study-plans" element={<StudyPlansPage />} />
                <Route path="/bookmarks" element={<BookmarksPage />} />
                <Route path="/revision" element={<RevisionPage />} />
                <Route path="/workspace" element={<WorkspacePage theme={theme} />} />
                <Route path="/workspace/:problemId" element={<WorkspacePage theme={theme} />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </main>
          </div>
          <LocalDataMigrationModal />
        </div>
      </ActiveHandleProvider>
    </AuthProvider>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
