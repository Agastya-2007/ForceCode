import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Navbar } from './components/Navbar';
import { ObsidianBackground } from './components/ObsidianBackground';
import { LocalDataMigrationModal } from './components/LocalDataMigrationModal';
import { CommandPalette } from './components/CommandPalette';
import { useTheme } from './hooks/useTheme';
import { AuthProvider } from './hooks/useAuth';
import { ActiveHandleProvider } from './hooks/useActiveHandle';
import { ToastProvider } from './hooks/useToast';
import { ProblemsPage } from './features/problems/ProblemsPage';

const DashboardPage = lazy(() =>
  import('./features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const StudyPlansPage = lazy(() =>
  import('./features/studyPlans/StudyPlansPage').then((m) => ({ default: m.StudyPlansPage })),
);
const SkillTreePage = lazy(() =>
  import('./features/skillTree/SkillTreePage').then((m) => ({ default: m.SkillTreePage })),
);
const BookmarksPage = lazy(() =>
  import('./features/bookmarks/BookmarksPage').then((m) => ({ default: m.BookmarksPage })),
);
const RevisionPage = lazy(() =>
  import('./features/revision/RevisionPage').then((m) => ({ default: m.RevisionPage })),
);
const WorkspacePage = lazy(() =>
  import('./features/workspace/WorkspacePage').then((m) => ({ default: m.WorkspacePage })),
);
const PrivacyTermsPage = lazy(() =>
  import('./features/legal/PrivacyTermsPage').then((m) => ({ default: m.PrivacyTermsPage })),
);

function RouteLoadingFallback() {
  return (
    <div
      className="mx-auto flex min-h-[50vh] w-full max-w-[1320px] items-center justify-center px-6"
      role="status"
      aria-label="Loading view"
    >
      <div
        className="flex items-center gap-2.5 rounded-[10px] border px-4 py-2.5 font-mono text-[12px]"
        style={{
          backgroundColor: 'var(--fc-bg-panel)',
          borderColor: 'var(--fc-border)',
          color: 'var(--fc-text-secondary)',
        }}
      >
        <span
          className="h-2 w-2 animate-pulse rounded-full"
          style={{ backgroundColor: 'var(--fc-accent)' }}
        />
        <span>Loading ForceCode module…</span>
      </div>
    </div>
  );
}

export function AppShell() {
  const { theme, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const isWorkspace = pathname.startsWith('/workspace');
  const [commandOpen, setCommandOpen] = useState(false);
  const [focusModeActive, setFocusModeActive] = useState(false);

  useEffect(() => {
    const onFocusMode = (event: Event) => {
      const custom = event as CustomEvent<{ active?: boolean }>;
      setFocusModeActive(Boolean(custom.detail?.active));
    };
    window.addEventListener('fc:focus-mode', onFocusMode);
    return () => window.removeEventListener('fc:focus-mode', onFocusMode);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <AuthProvider>
      <ActiveHandleProvider>
        <ToastProvider>
          <div className="relative flex min-h-screen flex-col">
            <a href="#main-content" className="fc-skip-link">
              Skip to main content
            </a>
            <ObsidianBackground subtle={isWorkspace || focusModeActive} />
            <div className="relative z-10 flex min-h-screen flex-col">
              {!focusModeActive && (
                <Navbar
                  theme={theme}
                  onToggleTheme={toggleTheme}
                  compact={isWorkspace}
                  onOpenCommandPalette={() => setCommandOpen(true)}
                />
              )}
              <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
                <Suspense fallback={<RouteLoadingFallback />}>
                  <Routes>
                    <Route path="/" element={<ProblemsPage theme={theme} />} />
                    <Route path="/dashboard" element={<DashboardPage />} />
                    <Route path="/study-plans" element={<StudyPlansPage />} />
                    <Route path="/skills" element={<SkillTreePage />} />
                    <Route path="/bookmarks" element={<BookmarksPage />} />
                    <Route path="/revision" element={<RevisionPage />} />
                    <Route path="/workspace" element={<WorkspacePage theme={theme} />} />
                    <Route path="/workspace/:problemId" element={<WorkspacePage theme={theme} />} />
                    <Route path="/privacy" element={<PrivacyTermsPage />} />
                    <Route path="/terms" element={<PrivacyTermsPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Suspense>
              </main>
              {!isWorkspace && !focusModeActive && (
                <footer
                  className="mx-auto flex w-full max-w-[1320px] flex-wrap items-center justify-between gap-3 border-t px-6 py-4 text-[11px]"
                  style={{
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-muted)',
                  }}
                >
                  <span>
                    ForceCode · Built atop official Codeforces API & OpenID Connect · Remote execution via Judge0 CE & Wandbox
                  </span>
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setCommandOpen(true)}
                      className="font-mono hover:text-[var(--fc-text-primary)]"
                    >
                      ⌘K Command Palette
                    </button>
                    <Link to="/privacy" className="hover:text-[var(--fc-text-primary)]">
                      Privacy
                    </Link>
                    <Link to="/terms" className="hover:text-[var(--fc-text-primary)]">
                      Terms
                    </Link>
                  </div>
                </footer>
              )}
            </div>
            <CommandPalette
              open={commandOpen}
              onClose={() => setCommandOpen(false)}
              theme={theme}
              onToggleTheme={toggleTheme}
            />
            <LocalDataMigrationModal />
          </div>
        </ToastProvider>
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
