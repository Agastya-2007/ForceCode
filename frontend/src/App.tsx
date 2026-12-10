import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { useTheme } from './hooks/useTheme';
import { ProblemsPage } from './features/problems/ProblemsPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { StudyPlansPage } from './features/studyPlans/StudyPlansPage';
import { WorkspacePage } from './features/workspace/WorkspacePage';

export function AppShell() {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar theme={theme} onToggleTheme={toggleTheme} />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<ProblemsPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/study-plans" element={<StudyPlansPage />} />
          <Route path="/workspace" element={<WorkspacePage />} />
          <Route path="/workspace/:problemId" element={<WorkspacePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}
