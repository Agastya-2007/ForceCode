import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Check,
  ChevronRight,
  Clock,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  HardDrive,
  Keyboard,
  Lock,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Puzzle,
  RefreshCw,
  RotateCcw,
  Send,
  Square,
  Terminal,
  Timer,
  Trash2,
  X,
} from 'lucide-react';
import {
  ApiError,
  cancelSubmissionIntent,
  clearRunHistory,
  confirmSubmissionCandidate,
  createSubmissionIntent,
  deleteImportedSubmissionSource,
  deleteProblemStatement,
  deleteRunHistoryItem,
  executeCode,
  getExecutionRuntimes,
  getProblemById,
  getProblemStatement,
  getRunHistory,
  getStatementCacheStats,
  getUserSubmissions,
  linkBrowserSubmissionId,
  listSubmissionIntents,
  saveImportedSubmissionSource,
  trackSubmissionIntent,
} from '../../api/client';
import {
  ApiExecutionRun,
  ApiProblemDetail,
  ApiProblemStatement,
  ApiRuntimesResponse,
  ApiStatementCacheStats,
  ApiSubmissionIntent,
  ApiSubmissionItem,
  ComparisonMode,
  ExecutionCaseInput,
  LanguageId,
  SampleTestCase,
  ThemeMode,
} from '../../types';
import {
  getCodeforcesSubmissionUrl,
  getLocalSnapshotsForProblem,
} from '../../services/submissionStore';
import { useBookmarks } from '../../hooks/useBookmarks';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { useOptionalAuth } from '../../hooks/useAuth';
import { useOptionalToast } from '../../hooks/useToast';
import {
  SubmissionDetectedEvent,
  useExtensionBridge,
} from '../../hooks/useExtensionBridge';
import { getCodeDraftKey } from '../../utils/draftStorage';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { CodeEditor } from '../../components/CodeEditor';
import { StatementRenderer } from '../../components/StatementRenderer';
import { Button } from '../../components/ui/Button';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { Tabs } from '../../components/ui/Tabs';
import { Tooltip } from '../../components/ui/Tooltip';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { SubmissionDetailView } from './SubmissionDetailView';
import { TestCaseConsole } from './TestCaseConsole';
import { StatementImportPanel } from './StatementImportPanel';
import { NotesEditor } from './NotesEditor';
import { QuickLearningActions } from './QuickLearningActions';
import { RunHistoryPanel } from './RunHistoryPanel';
import { OfficialVerdictPanel } from './OfficialVerdictPanel';

const DEFAULT_LANGUAGE_OPTIONS: DropdownOption<LanguageId>[] = [
  { value: 'cpp20', label: 'C++20 (GCC 14.1.0)' },
  { value: 'cpp17', label: 'C++17 (GCC 14.1.0)' },
  { value: 'python3', label: 'Python (3.13.2)' },
  { value: 'pypy3', label: 'PyPy 3 (Codeforces)' },
  { value: 'java21', label: 'Java (JDK 17.0.6)' },
];

type IndentOption = '4' | '2';

const INDENT_OPTIONS: DropdownOption<IndentOption>[] = [
  { value: '4', label: '4 spaces' },
  { value: '2', label: '2 spaces' },
];

type FontSizeOption = '12' | '13' | '14' | '16';

const FONT_SIZE_OPTIONS: DropdownOption<FontSizeOption>[] = [
  { value: '12', label: '12px' },
  { value: '13', label: '13px' },
  { value: '14', label: '14px' },
  { value: '16', label: '16px' },
];

function formatTimerClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const CPP_STARTER = `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}
`;

const PYTHON_STARTER = `import sys

def solve() -> None:
    data = sys.stdin.read().split()
    pass

if __name__ == "__main__":
    solve()
`;

const STARTER_CODE: Record<LanguageId, string> = {
  cpp17: CPP_STARTER,
  cpp20: CPP_STARTER,
  python3: PYTHON_STARTER,
  pypy3: PYTHON_STARTER,
  java21: `import java.io.*;
import java.util.*;

// Codeforces & Judge0 require class name Main
public class Main {
    public static void main(String[] args) throws Exception {
    }
}
`,
};

function buildCodeforcesUrl(problem: ApiProblemDetail): string {
  if (problem.contest_id !== null && problem.problem_index) {
    if (problem.contest_id >= 100000) {
      return `https://codeforces.com/gym/${problem.contest_id}/problem/${problem.problem_index}`;
    }
    return `https://codeforces.com/problemset/problem/${problem.contest_id}/${problem.problem_index}`;
  }
  return 'https://codeforces.com/problemset';
}

function formatSubmissionDate(seconds: number): string {
  if (!seconds) return 'Unknown';
  return new Date(seconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface WorkspacePageProps {
  theme: ThemeMode;
}

export function WorkspacePage({ theme }: WorkspacePageProps) {
  const { problemId: rawParam } = useParams<{ problemId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetProblemId = rawParam?.trim() || '1850E';

  const { activeHandle, refreshCachedDashboard, syncAndSelectHandle } = useActiveHandle();
  const { authenticated, session, ownerKey, loading: authLoading } = useOptionalAuth();
  const toast = useOptionalToast();
  const verifiedHandle = authenticated ? session?.account?.handle ?? null : null;
  const canSubmitOfficial = Boolean(
    authenticated && session?.permissions?.can_submit_official && verifiedHandle,
  );
  const effectiveSubmissionHandle = activeHandle || verifiedHandle || '';
  const canImportPersonalSource = Boolean(
    verifiedHandle &&
      effectiveSubmissionHandle &&
      verifiedHandle.toLowerCase() === effectiveSubmissionHandle.toLowerCase(),
  );

  const { isBookmarked, toggleBookmark } = useBookmarks(activeHandle);

  const [activeIntent, setActiveIntent] = useState<ApiSubmissionIntent | null>(null);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [prefillCompiler, setPrefillCompiler] = useState<string | null>(null);
  const [trackingBusy, setTrackingBusy] = useState(false);
  const [importingSource, setImportingSource] = useState(false);
  const [sourceImportError, setSourceImportError] = useState<string | null>(null);
  const [submissionsRefreshTick, setSubmissionsRefreshTick] = useState(0);

  const refreshAfterTerminalVerdict = useCallback(() => {
    setSubmissionsRefreshTick((t) => t + 1);
    setRetryTick((t) => t + 1);
    if (
      verifiedHandle &&
      (!activeHandle || activeHandle.toLowerCase() === verifiedHandle.toLowerCase())
    ) {
      refreshCachedDashboard().catch(() => {});
    }
  }, [activeHandle, refreshCachedDashboard, verifiedHandle]);

  const handleBrowserSubmissionDetected = useCallback(
    async (evt: SubmissionDetectedEvent) => {
      try {
        const linked = await linkBrowserSubmissionId(
          evt.intentId,
          evt.officialSubmissionId,
          evt.browserHandle,
        );
        setActiveIntent(linked);
        setSubmitError(null);
        if (linked.status === 'terminal') {
          refreshAfterTerminalVerdict();
        }
      } catch (err) {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Unable to link browser submission with ForceCode intent.',
        );
      }
    },
    [refreshAfterTerminalVerdict],
  );

  const {
    extensionReady,
    importViaExtension,
    prepareSubmissionViaExtension,
    importSubmissionSourceViaExtension,
  } = useExtensionBridge(handleBrowserSubmissionDetected);

  const [problem, setProblem] = useState<ApiProblemDetail | null>(null);
  const [problemLoading, setProblemLoading] = useState(true);
  const [problemError, setProblemError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [statement, setStatement] = useState<ApiProblemStatement | null>(null);
  const [statementLoading, setStatementLoading] = useState(true);
  const [statementImportError, setStatementImportError] = useState<string | null>(null);
  const [importingViaExt, setImportingViaExt] = useState(false);
  const [showManualImport, setShowManualImport] = useState(false);
  const [cacheStats, setCacheStats] = useState<ApiStatementCacheStats | null>(null);
  const [copiedSampleIdx, setCopiedSampleIdx] = useState<string | null>(null);

  const [submissionsScope, setSubmissionsScope] = useState<'problem' | 'all'>('problem');
  const [remoteSubmissions, setRemoteSubmissions] = useState<ApiSubmissionItem[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionsError, setSubmissionsError] = useState<string | null>(null);

  const [leftTab, setLeftTab] = useState<'description' | 'submissions' | 'notes' | 'runs'>(
    'description',
  );
  const [mobilePane, setMobilePane] = useState<'problem' | 'editor'>('problem');
  const [splitPercent, setSplitPercent] = useState(48);
  const [language, setLanguage] = useState<LanguageId>('cpp20');
  const [runtimesInfo, setRuntimesInfo] = useState<ApiRuntimesResponse | null>(null);
  const [comparisonMode, setComparisonMode] = useState<ComparisonMode>('normalized');
  const [runningExec, setRunningExec] = useState(false);
  const [lastRun, setLastRun] = useState<ApiExecutionRun | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [runHistory, setRunHistory] = useState<ApiExecutionRun[]>([]);
  const [runHistoryLoading, setRunHistoryLoading] = useState(false);
  const [runHistoryError, setRunHistoryError] = useState<string | null>(null);
  const runAbortRef = useRef<AbortController | null>(null);
  const [indentPref, setIndentPref] = useState<IndentOption>(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('forcecode_indent_size') : null;
    return saved === '2' ? '2' : '4';
  });
  const [editorFontSize, setEditorFontSize] = useState<FontSizeOption>(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('forcecode_editor_font_size') : null;
    return saved === '12' || saved === '14' || saved === '16' ? saved : '13';
  });
  const [focusMode, setFocusMode] = useState<boolean>(() => searchParams.get('focus') === '1');
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [timerMode, setTimerMode] = useState<'stopwatch' | 'countdown'>('stopwatch');
  const [timerGoalMinutes, setTimerGoalMinutes] = useState<number>(45);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [acCelebration, setAcCelebration] = useState<number | null>(null);
  const celebratedIntentRef = useRef<string | null>(null);
  const [code, setCode] = useState(
    () =>
      (typeof window !== 'undefined'
        ? window.localStorage.getItem(getCodeDraftKey(ownerKey, targetProblemId, 'cpp20'))
        : null) ?? STARTER_CODE.cpp20,
  );
  const [customCases, setCustomCases] = useState<SampleTestCase[]>([{ input: '', output: '' }]);
  const [showTags, setShowTags] = useState(false);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<number | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  const prevProblemIdRef = useRef(targetProblemId);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const savedProblemsQuery =
    typeof window !== 'undefined' ? window.sessionStorage.getItem('fc_problems_query') ?? '' : '';

  const activeId = problem?.problem_id ?? targetProblemId;

  const refreshCacheStats = () => {
    getStatementCacheStats()
      .then(setCacheStats)
      .catch(() => {});
  };

  // Fetch problem metadata + cached problem statement
  useEffect(() => {
    const controller = new AbortController();
    setProblemLoading(true);
    setProblemError(null);
    setStatementLoading(true);
    setStatementImportError(null);
    setShowManualImport(false);

    getProblemById(targetProblemId, controller.signal, activeHandle || null)
      .then((data) => {
        setProblem(data);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setProblem(null);
        setProblemError(
          err instanceof Error ? err.message : 'Unable to fetch problem metadata.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProblemLoading(false);
        }
      });

    getProblemStatement(targetProblemId, controller.signal)
      .then((stmt) => {
        setStatement(stmt);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (err instanceof ApiError && err.status === 404) {
          setStatement(null);
        } else {
          setStatement(null);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setStatementLoading(false);
        }
      });

    getStatementCacheStats(controller.signal)
      .then(setCacheStats)
      .catch(() => {});

    return () => controller.abort();
  }, [targetProblemId, activeHandle, retryTick]);

  // Deep-link ?submission=<id>, ?tab=<name>, ?focus=1
  useEffect(() => {
    const subParam = searchParams.get('submission');
    const tabParam = searchParams.get('tab');
    const focusParam = searchParams.get('focus');
    let dirty = false;
    const next = new URLSearchParams(searchParams);

    if (subParam) {
      const parsedId = Number(subParam);
      if (Number.isFinite(parsedId) && parsedId > 0) {
        setLeftTab('submissions');
        setSelectedSubmissionId(parsedId);
      }
      next.delete('submission');
      dirty = true;
    }
    if (
      tabParam === 'description' ||
      tabParam === 'submissions' ||
      tabParam === 'notes' ||
      tabParam === 'runs'
    ) {
      setLeftTab(tabParam);
      setMobilePane('problem');
      next.delete('tab');
      dirty = true;
    }
    if (focusParam === '1') {
      setFocusMode(true);
      next.delete('focus');
      dirty = true;
    }
    if (dirty) {
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Persist editor font size & broadcast Focus Mode to AppShell Navbar
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem('forcecode_editor_font_size', editorFontSize);
  }, [editorFontSize]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('fc:focus-mode', { detail: { active: focusMode } }));
    return () => {
      window.dispatchEvent(new CustomEvent('fc:focus-mode', { detail: { active: false } }));
    };
  }, [focusMode]);

  // Practice timer tick (never interrupts or discards drafts)
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSeconds((prev) => {
        if (timerMode === 'countdown') {
          if (prev <= 1) {
            setTimerRunning(false);
            toast?.pushToast({
              kind: 'info',
              title: 'Practice timer complete',
              description: `${timerGoalMinutes}m goal finished.`,
            });
            return 0;
          }
          return prev - 1;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerMode, timerGoalMinutes, toast]);

  // Subtle official acceptance celebration once per terminal OK intent
  useEffect(() => {
    if (
      activeIntent &&
      activeIntent.status === 'terminal' &&
      activeIntent.verdict === 'OK' &&
      celebratedIntentRef.current !== activeIntent.id
    ) {
      celebratedIntentRef.current = activeIntent.id;
      setAcCelebration(activeIntent.official_submission_id ?? 1);
      toast?.pushToast({
        kind: 'success',
        title: `Accepted on ${activeIntent.problem_id}`,
        description: activeIntent.official_submission_id
          ? `Official submission #${activeIntent.official_submission_id} passed!`
          : 'Official Codeforces verdict: Accepted.',
      });
      const timer = window.setTimeout(() => setAcCelebration(null), 5000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [activeIntent, toast]);

  // Workspace keyboard shortcuts (? toggles shortcuts popover; Esc exits Zen/Shortcuts)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditorOrInput = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable ||
            target.closest('.cm-editor')),
      );
      if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (zenMode) {
          setZenMode(false);
          return;
        }
      }
      if (!inEditorOrInput && e.key === '?' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutsOpen, zenMode]);

  // Load any active/recent submission intent for verified user on this problem
  useEffect(() => {
    if (authLoading || !authenticated) {
      setActiveIntent(null);
      return;
    }
    const controller = new AbortController();
    listSubmissionIntents(targetProblemId, controller.signal)
      .then((res) => {
        const latestActive = res.items.find(
          (it) =>
            it.status === 'awaiting_submission' ||
            it.status === 'needs_confirmation' ||
            it.status === 'in_queue' ||
            it.status === 'testing',
        );
        setActiveIntent(latestActive ?? res.items[0] ?? null);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authLoading, authenticated, targetProblemId, ownerKey]);

  // Bounded backoff polling while an official submission is actively queued/testing
  useEffect(() => {
    if (
      !authenticated ||
      !activeIntent ||
      (activeIntent.status !== 'in_queue' && activeIntent.status !== 'testing')
    ) {
      return;
    }

    let cancelled = false;
    let pollCount = 0;
    let timerId: number | null = null;
    const delays = [3000, 3500, 4500, 6000, 8000];

    const scheduleNext = () => {
      if (cancelled || pollCount >= 24) return;
      const delay = delays[Math.min(pollCount, delays.length - 1)];
      timerId = window.setTimeout(async () => {
        if (cancelled) return;
        pollCount += 1;
        try {
          const updated = await trackSubmissionIntent(activeIntent.id);
          if (cancelled) return;
          setActiveIntent(updated);
          if (updated.status === 'terminal') {
            refreshAfterTerminalVerdict();
            return;
          }
          if (updated.status === 'in_queue' || updated.status === 'testing') {
            scheduleNext();
          }
        } catch (err) {
          if (cancelled) return;
          if (err instanceof ApiError && err.rateLimited) {
            pollCount = Math.min(pollCount + 2, 24);
            scheduleNext();
          } else {
            setSubmitError(
              err instanceof Error ? err.message : 'Unable to refresh official verdict.',
            );
          }
        }
      }, delay);
    };

    scheduleNext();
    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [authenticated, activeIntent?.id, activeIntent?.status, refreshAfterTerminalVerdict]);

  // Fetch real user submissions when a handle is connected (or OIDC handle is active)
  useEffect(() => {
    if (!effectiveSubmissionHandle) {
      setRemoteSubmissions([]);
      setSubmissionsError(null);
      return;
    }
    const controller = new AbortController();
    setSubmissionsLoading(true);
    setSubmissionsError(null);

    getUserSubmissions(
      effectiveSubmissionHandle,
      {
        problemId: submissionsScope === 'problem' ? activeId : undefined,
        limit: 50,
      },
      controller.signal,
    )
      .then((res) => {
        setRemoteSubmissions(res.items);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setRemoteSubmissions([]);
        setSubmissionsError(
          err instanceof Error ? err.message : 'Unable to load submission history.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setSubmissionsLoading(false);
        }
      });

    return () => controller.abort();
  }, [effectiveSubmissionHandle, activeId, submissionsScope, submissionsRefreshTick, ownerKey]);

  // Load saved code draft per verified account owner + problemId + language
  useEffect(() => {
    if (authLoading) return;
    const savedDraft = window.localStorage.getItem(
      getCodeDraftKey(ownerKey, targetProblemId, language),
    );
    setCode(savedDraft ?? STARTER_CODE[language]);
  }, [authLoading, ownerKey, targetProblemId, language]);

  useEffect(() => {
    if (prevProblemIdRef.current === targetProblemId) return;
    prevProblemIdRef.current = targetProblemId;
    setSelectedSubmissionId(null);
    setCustomCases([{ input: '', output: '' }]);
    setLastRun(null);
    setRunError(null);
  }, [targetProblemId]);

  useEffect(() => {
    const controller = new AbortController();
    getExecutionRuntimes(controller.signal)
      .then(setRuntimesInfo)
      .catch(() => {});
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    setRunHistoryLoading(true);
    setRunHistoryError(null);
    getRunHistory(targetProblemId, controller.signal)
      .then((res) => setRunHistory(res.items))
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setRunHistoryError(err instanceof Error ? err.message : 'Unable to load run history.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setRunHistoryLoading(false);
      });
    return () => controller.abort();
  }, [authLoading, ownerKey, targetProblemId]);

  useEffect(() => {
    window.localStorage.setItem('forcecode_indent_size', indentPref);
  }, [indentPref]);

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (!draggingRef.current || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setSplitPercent(Math.min(72, Math.max(28, pct)));
    };
    const handleUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, []);

  const combinedSubmissions = useMemo(() => {
    const localSnaps = getLocalSnapshotsForProblem(
      submissionsScope === 'problem' ? activeId : undefined,
    );
    const snapIds = new Set(localSnaps.map((s) => s.submission_id));
    return [
      ...localSnaps,
      ...remoteSubmissions.filter((s) => !snapIds.has(s.submission_id)),
    ];
  }, [activeId, submissionsScope, remoteSubmissions]);

  const selectedSubmission = useMemo(
    () => combinedSubmissions.find((s) => s.submission_id === selectedSubmissionId) ?? null,
    [combinedSubmissions, selectedSubmissionId],
  );

  const handleCodeChange = (next: string) => {
    setCode(next);
    window.localStorage.setItem(getCodeDraftKey(ownerKey, targetProblemId, language), next);
  };

  const handleRestoreSnapshot = (restoredCode: string, targetLang: LanguageId) => {
    window.localStorage.setItem(
      getCodeDraftKey(ownerKey, targetProblemId, targetLang),
      restoredCode,
    );
    setLanguage(targetLang);
    setCode(restoredCode);
    setMobilePane('editor');
    setRestoreNotice(`Restored snapshot to ${targetLang.toUpperCase()} editor`);
    setTimeout(() => setRestoreNotice(null), 2400);
  };

  const languageOptions = useMemo<DropdownOption<LanguageId>[]>(() => {
    if (!runtimesInfo || !Array.isArray(runtimesInfo.languages)) return DEFAULT_LANGUAGE_OPTIONS;
    const byKey = new Map(runtimesInfo.languages.map((l) => [l.key, l.version_label]));
    return [
      { value: 'cpp20', label: byKey.get('cpp20') ?? 'C++20 (GCC 14.1.0)' },
      { value: 'cpp17', label: byKey.get('cpp17') ?? 'C++17 (GCC 14.1.0)' },
      { value: 'python3', label: byKey.get('python3') ?? 'Python (3.13.2)' },
      { value: 'pypy3', label: 'PyPy 3 (Codeforces)' },
      { value: 'java21', label: byKey.get('java') ?? 'Java (JDK 17.0.6)' },
    ];
  }, [runtimesInfo]);

  const triggerExtensionPrefill = async (intent: ApiSubmissionIntent) => {
    if (!extensionReady) {
      setSubmitError(
        'ForceCode Companion extension (v0.2.0) was not detected. Copy your code and open the official Codeforces submit page, then click Check Codeforces.',
      );
      return;
    }
    const res = await prepareSubmissionViaExtension({
      intentId: intent.id,
      expectedHandle: intent.cf_handle,
      problemId: intent.problem_id,
      contestId: intent.contest_id,
      problemIndex: intent.problem_index,
      languageId: intent.language_id,
      languageLabel: intent.language_label,
      targetMode: intent.target_mode,
      submitUrl: intent.submit_url,
      sourceCode: intent.handoff_source_code,
    });
    if (!res.ok) {
      setSubmitError(res.error || 'Extension could not pre-fill Codeforces submit form.');
    } else {
      setPrefillCompiler(res.selectedCompiler ?? null);
      setSubmitError(null);
    }
  };

  const handleOfficialSubmit = async () => {
    if (!canSubmitOfficial || submitBusy || !code.trim()) return;
    setSubmitBusy(true);
    setSubmitError(null);
    setPrefillCompiler(null);
    try {
      const intent = await createSubmissionIntent({
        problem_id: activeId,
        language_id: language,
        source_code: code,
      });
      setActiveIntent(intent);
      await triggerExtensionPrefill(intent);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to start official submission handoff.',
      );
    } finally {
      setSubmitBusy(false);
    }
  };

  const handleRefreshTracking = async () => {
    if (!activeIntent || trackingBusy) return;
    setTrackingBusy(true);
    setSubmitError(null);
    try {
      const updated = await trackSubmissionIntent(activeIntent.id);
      setActiveIntent(updated);
      if (updated.status === 'terminal') {
        refreshAfterTerminalVerdict();
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to check Codeforces status.');
    } finally {
      setTrackingBusy(false);
    }
  };

  const handleConfirmCandidate = async (submissionId: number) => {
    if (!activeIntent || trackingBusy) return;
    setTrackingBusy(true);
    setSubmitError(null);
    try {
      const updated = await confirmSubmissionCandidate(activeIntent.id, submissionId);
      setActiveIntent(updated);
      if (updated.status === 'terminal') {
        refreshAfterTerminalVerdict();
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to confirm candidate submission.');
    } finally {
      setTrackingBusy(false);
    }
  };

  const handleCancelTracking = async () => {
    if (!activeIntent) return;
    try {
      const cancelled = await cancelSubmissionIntent(activeIntent.id);
      setActiveIntent(cancelled);
      setSubmitError(null);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to stop local tracking.');
    }
  };

  const handleImportOfficialSource = async (
    sub: Pick<ApiSubmissionItem, 'submission_id' | 'problem_id' | 'contest_id'>,
  ) => {
    if (!verifiedHandle || importingSource) return;
    setImportingSource(true);
    setSourceImportError(null);
    try {
      const submissionUrl = getCodeforcesSubmissionUrl(sub.contest_id, sub.submission_id);
      const extracted = await importSubmissionSourceViaExtension({
        submissionId: sub.submission_id,
        problemId: sub.problem_id,
        contestId: sub.contest_id,
        expectedHandle: verifiedHandle,
        submissionUrl,
      });
      const saved = await saveImportedSubmissionSource(extracted);
      setRemoteSubmissions((prev) =>
        prev.map((item) =>
          item.submission_id === saved.submission_id
            ? {
                ...item,
                source_origin: 'codeforces_imported',
                source_code: saved.source_code,
                imported_at: saved.imported_at,
              }
            : item,
        ),
      );
      if (verifiedHandle && !activeHandle) {
        syncAndSelectHandle(verifiedHandle, true).catch(() => {});
      }
    } catch (err) {
      setSourceImportError(
        err instanceof Error ? err.message : 'Unable to import official source code.',
      );
    } finally {
      setImportingSource(false);
    }
  };

  const handleDeleteImportedSource = async (submissionId: number) => {
    setSourceImportError(null);
    try {
      await deleteImportedSubmissionSource(submissionId);
      setRemoteSubmissions((prev) =>
        prev.map((item) =>
          item.submission_id === submissionId
            ? {
                ...item,
                source_origin: item.handoff_snapshot_code
                  ? 'forcecode_snapshot'
                  : 'codeforces_historical',
                source_code: item.handoff_snapshot_code ?? null,
                imported_at: null,
              }
            : item,
        ),
      );
    } catch (err) {
      setSourceImportError(
        err instanceof Error ? err.message : 'Unable to delete imported source code.',
      );
    }
  };

  const handleRunCases = async (casesToRun: ExecutionCaseInput[]) => {
    if (runningExec) return;
    const controller = new AbortController();
    runAbortRef.current = controller;
    setRunningExec(true);
    setRunError(null);

    try {
      const result = await executeCode(
        {
          problem_id: activeId,
          language,
          source_code: code,
          cases: casesToRun,
          comparison_mode: comparisonMode,
        },
        controller.signal,
      );
      setLastRun(result);
      setRunHistory((prev) => [result, ...prev.filter((r) => r.run_id !== result.run_id)]);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setRunError('Run cancelled.');
        return;
      }
      setRunError(err instanceof Error ? err.message : 'Remote code execution failed.');
    } finally {
      if (runAbortRef.current === controller) {
        runAbortRef.current = null;
      }
      setRunningExec(false);
    }
  };

  const handleDefaultRun = () => {
    if (runningExec) return;
    if (statement?.samples && statement.samples.length > 0) {
      handleRunCases(
        statement.samples.slice(0, 8).map((s, idx) => ({
          label: `Case ${idx + 1}`,
          input: s.input,
          expected_output: s.output,
          is_custom: false,
        })),
      );
      return;
    }
    const cases = (customCases.length > 0 ? customCases : [{ input: '', output: '' }]).slice(0, 8);
    handleRunCases(
      cases.map((c, idx) => ({
        label: `Custom${cases.length > 1 ? ` ${idx + 1}` : ''}`,
        input: c.input,
        expected_output: c.output.trim() === '' ? null : c.output,
        is_custom: true,
      })),
    );
  };

  const handleCancelRun = () => {
    runAbortRef.current?.abort();
  };

  const handleDeleteRun = async (runId: string) => {
    await deleteRunHistoryItem(activeId, runId);
    setRunHistory((prev) => prev.filter((r) => r.run_id !== runId));
  };

  const handleClearRuns = async () => {
    await clearRunHistory(activeId);
    setRunHistory([]);
  };

  const codeEditedSinceRun = Boolean(lastRun && code !== lastRun.source_code);

  const handleExtensionImport = async () => {
    if (!problem || importingViaExt) return;
    setImportingViaExt(true);
    setStatementImportError(null);
    try {
      const cfProblemUrl = buildCodeforcesUrl(problem);
      const imported = await importViaExtension(problem.problem_id, cfProblemUrl);
      setStatement(imported);
      setShowManualImport(false);
      refreshCacheStats();
    } catch (err) {
      setStatementImportError(
        err instanceof Error ? err.message : 'Unable to import statement via extension.',
      );
    } finally {
      setImportingViaExt(false);
    }
  };

  const handleDeleteCachedStatement = async () => {
    try {
      await deleteProblemStatement(activeId);
      setStatement(null);
      refreshCacheStats();
    } catch (err) {
      setStatementImportError(
        err instanceof Error ? err.message : 'Unable to clear cached statement.',
      );
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedSampleIdx(key);
      setTimeout(() => setCopiedSampleIdx(null), 1200);
    } catch {
      // Clipboard unavailable in headless environments
    }
  };

  const indentSize: 2 | 4 = indentPref === '2' ? 2 : 4;
  const bookmarked = isBookmarked(activeId);
  const cfUrl = statement?.source_url || (problem ? buildCodeforcesUrl(problem) : 'https://codeforces.com/problemset');

  return (
    <div
      className={[
        'flex flex-col gap-2 px-3 pb-3 transition-all duration-200',
        focusMode ? 'h-screen pt-2' : 'h-[calc(100vh-76px)]',
      ].join(' ')}
    >
      {/* Subtle Focus Mode & Official AC Celebration Status Strip */}
      {(focusMode || zenMode || acCelebration !== null) && (
        <div
          className={[
            'flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-3 py-1.5 text-[11.5px]',
            acCelebration !== null ? 'fc-ac-celebration' : '',
          ].join(' ')}
          style={{
            backgroundColor:
              acCelebration !== null ? 'rgba(61, 214, 140, 0.08)' : 'var(--fc-bg-surface)',
            borderColor:
              acCelebration !== null ? 'rgba(61, 214, 140, 0.35)' : 'var(--fc-border)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            {acCelebration !== null && (
              <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: '#3DD68C' }}>
                <Check size={13} aria-hidden="true" />
                Official Codeforces Accepted — progress synchronized cleanly.
              </span>
            )}
            {(focusMode || zenMode) && (
              <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                {zenMode ? 'Zen Editor Active' : 'Focus Mode Active'} · {activeId}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {zenMode && (
              <Button variant="ghost" size="sm" onClick={() => setZenMode(false)}>
                Show Problem Pane
              </Button>
            )}
            {focusMode && (
              <Button variant="secondary" size="sm" onClick={() => setFocusMode(false)}>
                <Minimize2 size={12} />
                <span>Restore Navigation</span>
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Pane Toggle */}
      {!zenMode && (
        <div
          className="flex items-center gap-1 rounded-[10px] border p-1 md:hidden"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <button
            type="button"
            onClick={() => setMobilePane('problem')}
            className="flex-1 rounded-[7px] py-1.5 text-[12px] font-medium"
            style={{
              backgroundColor: mobilePane === 'problem' ? 'var(--fc-accent-soft)' : 'transparent',
              color: mobilePane === 'problem' ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
            }}
          >
            Problem
          </button>
          <button
            type="button"
            onClick={() => setMobilePane('editor')}
            className="flex-1 rounded-[7px] py-1.5 text-[12px] font-medium"
            style={{
              backgroundColor: mobilePane === 'editor' ? 'var(--fc-accent-soft)' : 'transparent',
              color: mobilePane === 'editor' ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
            }}
          >
            Code Editor
          </button>
        </div>
      )}

      {/* Resizable Split Workspace */}
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANE: Integrated Problem Statement, Submissions & Notes */}
        {!zenMode && (
          <section
            aria-label="Problem statement pane"
            className={[
              'flex min-h-0 flex-col overflow-hidden rounded-[12px] border',
              mobilePane === 'problem' ? 'flex w-full' : 'hidden md:flex',
            ].join(' ')}
            style={{
              width: typeof window !== 'undefined' && window.innerWidth >= 768 ? `${splitPercent}%` : undefined,
              backgroundColor: 'var(--fc-bg-panel)',
              borderColor: 'var(--fc-border-strong)',
            }}
          >
          {/* Left Panel Tabs + Back Link */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div className="flex items-center gap-2">
              <Link
                to={`/${savedProblemsQuery}`}
                className="fc-focus inline-flex items-center gap-1 rounded px-1.5 py-1 text-[11px] font-medium transition-colors hover:text-[var(--fc-accent)]"
                style={{ color: 'var(--fc-text-secondary)' }}
                title="Back to Problems (preserves filters & page)"
              >
                <ArrowLeft size={12} />
                <span className="hidden sm:inline">Problems</span>
              </Link>
              <span style={{ color: 'var(--fc-border-strong)' }}>|</span>
              <Tabs
                ariaLabel="Problem panel tabs"
                activeId={leftTab}
                onChange={(nextTab) => {
                  setLeftTab(nextTab);
                  if (nextTab !== 'submissions') {
                    setSelectedSubmissionId(null);
                  }
                }}
                items={[
                  { id: 'description', label: 'Description' },
                  { id: 'submissions', label: 'Submissions' },
                  { id: 'notes', label: 'Notes' },
                  { id: 'runs', label: `Runs${runHistory.length > 0 ? ` (${runHistory.length})` : ''}` },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <QuickLearningActions problemId={activeId} activeHandle={activeHandle} />

              <button
                type="button"
                onClick={() => toggleBookmark(activeId)}
                aria-label={`Bookmark ${problem?.name ?? activeId}`}
                aria-pressed={bookmarked}
                className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors hover:border-[var(--fc-border-amber)]"
                style={{
                  borderColor: bookmarked ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                  backgroundColor: bookmarked ? 'var(--fc-accent-soft)' : 'transparent',
                  color: bookmarked ? 'var(--fc-accent)' : 'var(--fc-text-secondary)',
                }}
              >
                <Bookmark size={11} fill={bookmarked ? 'currentColor' : 'none'} />
                <span>{bookmarked ? 'Saved' : 'Save'}</span>
              </button>

              <a
                href={cfUrl}
                target="_blank"
                rel="noreferrer"
                className="fc-focus inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] transition-colors hover:text-[var(--fc-accent)]"
                style={{ color: 'var(--fc-text-secondary)' }}
              >
                <span>Codeforces</span>
                <ExternalLink size={11} />
              </a>
            </div>
          </div>

          {/* Left Scroll Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {leftTab === 'description' && (
              problemLoading && statementLoading ? (
                <LoadingSkeleton rows={6} />
              ) : problemError || !problem ? (
                <div className="flex flex-col items-start gap-3 rounded-[10px] border p-4" style={{ borderColor: 'var(--fc-border)' }}>
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={16} style={{ color: 'var(--fc-danger)' }} aria-hidden="true" />
                    <h1 className="font-display text-[16px] font-bold">
                      Unable to Load Problem Metadata ({targetProblemId})
                    </h1>
                  </div>
                  <p className="text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    {problemError ?? 'Problem not found in the local SQLite cache.'}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setRetryTick((t) => t + 1)}>
                      <RefreshCw size={12} />
                      <span>Retry</span>
                    </Button>
                    <a
                      href={cfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium"
                      style={{
                        borderColor: 'var(--fc-border)',
                        color: 'var(--fc-text-secondary)',
                      }}
                    >
                      <span>Open Codeforces Problemset</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-4">
                  {/* Problem Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                          {problem.problem_id}
                        </span>
                        <h1 className="font-display text-[20px] font-bold tracking-tight">
                          {statement?.title || problem.name}
                        </h1>
                        {problem.user_status !== null && (
                          <StatusBadge status={problem.user_status} />
                        )}
                      </div>
                      <div
                        className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px]"
                        style={{ color: 'var(--fc-text-secondary)' }}
                      >
                        <RatingBadge rating={problem.rating} />
                        {statement?.time_limit && (
                          <span className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]" style={{ borderColor: 'var(--fc-border)' }}>
                            <Clock size={10} style={{ color: 'var(--fc-accent)' }} />
                            {statement.time_limit}
                          </span>
                        )}
                        {statement?.memory_limit && (
                          <span className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px]" style={{ borderColor: 'var(--fc-border)' }}>
                            <HardDrive size={10} style={{ color: 'var(--fc-accent)' }} />
                            {statement.memory_limit}
                          </span>
                        )}
                        <span>Global solved: {problem.solved_count.toLocaleString()}</span>
                        {problem.user_attempts !== null && problem.user_attempts > 0 && (
                          <>
                            <span>·</span>
                            <span style={{ color: 'var(--fc-accent-light)' }}>
                              Your attempts: {problem.user_attempts}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Contest Metadata Strip */}
                  {problem.contest_name && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border px-3.5 py-2"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.02)',
                        borderColor: 'var(--fc-border)',
                      }}
                    >
                      <span className="text-[11.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
                        {problem.contest_name}{' '}
                        {problem.contest_id !== null && (
                          <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                            (#{problem.contest_id} · {problem.problem_index})
                          </span>
                        )}
                      </span>
                      {cacheStats && (
                        <span className="inline-flex items-center gap-1 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                          <Database size={10} />
                          Cache: {cacheStats.cached_count} ({formatBytes(cacheStats.total_bytes)})
                        </span>
                      )}
                    </div>
                  )}

                  {statementImportError && (
                    <div
                      role="alert"
                      className="rounded-[8px] border px-3 py-2 text-[12px]"
                      style={{
                        backgroundColor: 'rgba(239, 83, 80, 0.08)',
                        borderColor: 'rgba(239, 83, 80, 0.35)',
                        color: 'var(--fc-text-primary)',
                      }}
                    >
                      {statementImportError}
                    </div>
                  )}

                  {/* Either Integrated Cached Statement OR Seamless Import Prompt */}
                  {statement ? (
                    <div className="flex flex-col gap-4" data-testid="integrated-statement">
                      {/* Main Problem Statement */}
                      <StatementRenderer html={statement.statement_html} />

                      {/* Input Specification */}
                      {statement.input_spec_html && (
                        <div
                          className="rounded-[9px] border p-3.5"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.02)',
                            borderColor: 'var(--fc-border)',
                          }}
                        >
                          <h2
                            className="mb-1.5 font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                            style={{ color: 'var(--fc-accent-light)' }}
                          >
                            Input {statement.input_format_label ? `(${statement.input_format_label})` : ''}
                          </h2>
                          <StatementRenderer html={statement.input_spec_html} />
                        </div>
                      )}

                      {/* Output Specification */}
                      {statement.output_spec_html && (
                        <div
                          className="rounded-[9px] border p-3.5"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.02)',
                            borderColor: 'var(--fc-border)',
                          }}
                        >
                          <h2
                            className="mb-1.5 font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                            style={{ color: 'var(--fc-accent-light)' }}
                          >
                            Output {statement.output_format_label ? `(${statement.output_format_label})` : ''}
                          </h2>
                          <StatementRenderer html={statement.output_spec_html} />
                        </div>
                      )}

                      {/* Sample Test Cases inside Description */}
                      {statement.samples && statement.samples.length > 0 && (
                        <div className="flex flex-col gap-2.5">
                          <h2
                            className="font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                            style={{ color: 'var(--fc-text-muted)' }}
                          >
                            Sample Test Cases ({statement.samples.length})
                          </h2>
                          {statement.samples.map((s, idx) => (
                            <div
                              key={idx}
                              className="overflow-hidden rounded-[9px] border"
                              style={{
                                borderColor: 'var(--fc-border)',
                                backgroundColor: 'var(--fc-bg-editor)',
                              }}
                            >
                              <div
                                className="flex items-center justify-between border-b px-3 py-1.5 text-[11px]"
                                style={{
                                  borderColor: 'var(--fc-border)',
                                  backgroundColor: 'rgba(255, 255, 255, 0.025)',
                                }}
                              >
                                <span className="font-mono font-medium">Example {idx + 1}</span>
                                <div className="flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(s.input, `stmt-in-${idx}`)}
                                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                                    style={{ color: 'var(--fc-text-secondary)' }}
                                  >
                                    {copiedSampleIdx === `stmt-in-${idx}` ? <Check size={11} /> : <Copy size={11} />}
                                    <span>{copiedSampleIdx === `stmt-in-${idx}` ? 'Copied' : 'Copy Input'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyText(s.output, `stmt-out-${idx}`)}
                                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                                    style={{ color: 'var(--fc-text-secondary)' }}
                                  >
                                    {copiedSampleIdx === `stmt-out-${idx}` ? <Check size={11} /> : <Copy size={11} />}
                                    <span>{copiedSampleIdx === `stmt-out-${idx}` ? 'Copied' : 'Copy Output'}</span>
                                  </button>
                                </div>
                              </div>
                              <div
                                className="grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0"
                                style={{ borderColor: 'var(--fc-border)' }}
                              >
                                <div className="p-3">
                                  <p className="mb-1 font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                                    Input
                                  </p>
                                  <pre className="overflow-x-auto font-mono text-[12px] whitespace-pre">{s.input}</pre>
                                </div>
                                <div className="p-3" style={{ borderColor: 'var(--fc-border)' }}>
                                  <p className="mb-1 font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                                    Output
                                  </p>
                                  <pre className="overflow-x-auto font-mono text-[12px] whitespace-pre">{s.output}</pre>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Explanatory Notes */}
                      {statement.notes_html && (
                        <div
                          className="rounded-[9px] border p-3.5"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.015)',
                            borderColor: 'var(--fc-border)',
                          }}
                        >
                          <h2
                            className="mb-1.5 font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                            style={{ color: 'var(--fc-text-muted)' }}
                          >
                            Note
                          </h2>
                          <StatementRenderer html={statement.notes_html} />
                        </div>
                      )}

                      {/* Attribution & Local Cache Controls */}
                      <div
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border px-3 py-2 text-[11px]"
                        style={{
                          borderColor: 'var(--fc-border)',
                          backgroundColor: 'rgba(255, 255, 255, 0.015)',
                          color: 'var(--fc-text-muted)',
                        }}
                      >
                        <span>
                          Source:{' '}
                          <a href={statement.source_url} target="_blank" rel="noreferrer" className="underline hover:text-[var(--fc-accent)]">
                            Codeforces
                          </a>{' '}
                          · Cached ({statement.import_source}, {formatBytes(statement.size_bytes)})
                        </span>
                        <div className="flex items-center gap-2">
                          {extensionReady && (
                            <Button
                              variant="ghost"
                              size="sm"
                              loading={importingViaExt}
                              onClick={handleExtensionImport}
                            >
                              <RefreshCw size={11} />
                              <span>Refresh</span>
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowManualImport((v) => !v)}
                          >
                            <span>Edit / Paste</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleDeleteCachedStatement}
                            aria-label="Delete cached statement"
                          >
                            <Trash2 size={11} />
                            <span>Clear</span>
                          </Button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    /* Not Cached Yet: Seamless 1-Click Extension Import + Manual/Companion Fallbacks */
                    <div
                      className="flex flex-col items-start gap-3 rounded-[10px] border p-4"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.02)',
                        borderColor: 'var(--fc-border-amber)',
                      }}
                    >
                      <div className="flex items-center gap-2">
                        <Download size={15} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
                        <h2 className="font-display text-[14px] font-semibold">
                          Load Problem Statement into ForceCode
                        </h2>
                      </div>
                      <p className="text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                        Codeforces protects problem pages with Cloudflare and does not serve
                        statements via its REST API. Import this problem once from your own
                        browser session to cache its statement, KaTeX math, images, and sample
                        cases locally.
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        {extensionReady ? (
                          <Button
                            variant="primary"
                            size="sm"
                            loading={importingViaExt}
                            onClick={handleExtensionImport}
                          >
                            <Puzzle size={12} />
                            <span>{importingViaExt ? 'Importing...' : 'Load Statement via Extension'}</span>
                          </Button>
                        ) : (
                          <a
                            href={cfUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-semibold"
                            style={{
                              background: 'linear-gradient(135deg, var(--fc-accent-light), var(--fc-accent) 45%, var(--fc-accent-deep))',
                              borderColor: 'rgba(255, 219, 159, 0.45)',
                              color: '#0a0b0e',
                            }}
                          >
                            <span>Open Official Problem on Codeforces</span>
                            <ExternalLink size={12} />
                          </a>
                        )}

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setShowManualImport((v) => !v)}
                        >
                          <span>Manual / Companion Import</span>
                        </Button>

                        {extensionReady && (
                          <a
                            href={cfUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="fc-focus inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] hover:text-[var(--fc-accent)]"
                            style={{ color: 'var(--fc-text-secondary)' }}
                          >
                            <span>Open on CF</span>
                            <ExternalLink size={11} />
                          </a>
                        )}
                      </div>

                      {!extensionReady && (
                        <p className="font-mono text-[10.5px]" style={{ color: 'var(--fc-text-muted)' }}>
                          Tip: Load the lightweight <code>extension/</code> folder as an unpacked
                          Chrome/Edge extension for 1-click statement &amp; sample importing.
                        </p>
                      )}
                    </div>
                  )}

                  {showManualImport && (
                    <StatementImportPanel
                      problemId={problem.problem_id}
                      defaultTitle={`${problem.problem_index}. ${problem.name}`}
                      sourceUrl={cfUrl}
                      existing={statement}
                      onImported={(saved) => {
                        setStatement(saved);
                        setShowManualImport(false);
                        refreshCacheStats();
                      }}
                      onClose={() => setShowManualImport(false)}
                    />
                  )}

                  {/* Spoiler-Safe Real Tags Toggle */}
                  <div className="border-t pt-3" style={{ borderColor: 'var(--fc-border)' }}>
                    <button
                      type="button"
                      onClick={() => setShowTags((v) => !v)}
                      className="fc-focus inline-flex cursor-pointer items-center gap-1.5 rounded text-[12px] font-medium hover:text-[var(--fc-accent)]"
                      style={{ color: 'var(--fc-text-secondary)' }}
                    >
                      {showTags ? <EyeOff size={13} /> : <Eye size={13} />}
                      <span>{showTags ? 'Hide Problem Tags' : 'Show Problem Tags'}</span>
                    </button>
                    {showTags && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {problem.tags.length === 0 ? (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                            No tags listed by Codeforces.
                          </span>
                        ) : (
                          problem.tags.map((t) => (
                            <span
                              key={t}
                              className="rounded-[4px] border px-2 py-0.5 text-[11px]"
                              style={{
                                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                                borderColor: 'var(--fc-border)',
                                color: 'var(--fc-text-secondary)',
                              }}
                            >
                              {t}
                            </span>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {leftTab === 'submissions' && (
              selectedSubmission ? (
                <SubmissionDetailView
                  submission={selectedSubmission}
                  theme={theme}
                  onBack={() => {
                    setSelectedSubmissionId(null);
                    setSourceImportError(null);
                  }}
                  onRestoreCode={handleRestoreSnapshot}
                  canImportSource={canImportPersonalSource}
                  extensionReady={extensionReady}
                  importingSource={importingSource}
                  importError={sourceImportError}
                  onImportSource={handleImportOfficialSource}
                  onDeleteImportedSource={handleDeleteImportedSource}
                />
              ) : (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setSubmissionsScope('problem')}
                        className="fc-focus cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[10px] transition-colors"
                        style={{
                          backgroundColor:
                            submissionsScope === 'problem' ? 'var(--fc-accent-soft)' : 'transparent',
                          borderColor:
                            submissionsScope === 'problem' ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                          color:
                            submissionsScope === 'problem'
                              ? 'var(--fc-accent-light)'
                              : 'var(--fc-text-secondary)',
                        }}
                      >
                        This Problem ({activeId})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSubmissionsScope('all')}
                        className="fc-focus cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[10px] transition-colors"
                        style={{
                          backgroundColor:
                            submissionsScope === 'all' ? 'var(--fc-accent-soft)' : 'transparent',
                          borderColor:
                            submissionsScope === 'all' ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                          color:
                            submissionsScope === 'all'
                              ? 'var(--fc-accent-light)'
                              : 'var(--fc-text-secondary)',
                        }}
                      >
                        All Recent
                      </button>
                    </div>

                    {effectiveSubmissionHandle && (
                      <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                        Handle: {effectiveSubmissionHandle}
                      </span>
                    )}
                  </div>

                  {!effectiveSubmissionHandle && combinedSubmissions.length === 0 ? (
                    <EmptyState
                      title="No Codeforces Handle Connected"
                      description="Connect and sync your Codeforces handle on the Dashboard to view your real submission history for this problem."
                      action={
                        <Link
                          to="/dashboard"
                          className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium"
                          style={{
                            backgroundColor: 'var(--fc-accent-soft)',
                            borderColor: 'var(--fc-accent-border)',
                            color: 'var(--fc-accent-light)',
                          }}
                        >
                          Connect Handle on Dashboard
                        </Link>
                      }
                    />
                  ) : submissionsLoading ? (
                    <LoadingSkeleton rows={4} />
                  ) : submissionsError ? (
                    <div
                      className="rounded-[9px] border p-3 text-[12px]"
                      style={{
                        borderColor: 'rgba(239, 83, 80, 0.35)',
                        color: 'var(--fc-text-secondary)',
                      }}
                    >
                      {submissionsError}
                    </div>
                  ) : combinedSubmissions.length === 0 ? (
                    <EmptyState
                      title={`No submissions found for ${activeId}`}
                      description="You haven't submitted to this problem with the connected handle yet (or switch to All Recent)."
                    />
                  ) : (
                    combinedSubmissions.map((sub) => {
                      const hasSource = sub.source_code !== null;
                      return (
                        <button
                          key={sub.submission_id}
                          type="button"
                          onClick={() => setSelectedSubmissionId(sub.submission_id)}
                          className="fc-focus group flex w-full cursor-pointer items-center justify-between rounded-[9px] border px-3.5 py-2.5 text-left text-[12px] transition-colors duration-150 hover:border-[var(--fc-border-amber)] hover:bg-[var(--fc-bg-hover)]"
                          style={{
                            backgroundColor: 'var(--fc-bg-editor)',
                            borderColor: 'var(--fc-border)',
                          }}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className="font-mono font-semibold"
                                style={{
                                  color:
                                    sub.verdict === 'OK' ? 'var(--fc-success)' : 'var(--fc-danger)',
                                }}
                              >
                                {sub.verdict ?? 'PENDING'}
                              </span>
                              <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                                #{sub.submission_id}
                              </span>
                              {submissionsScope === 'all' && (
                                <span
                                  className="rounded px-1.5 py-0.5 font-mono text-[9px]"
                                  style={{
                                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                                    color: 'var(--fc-text-secondary)',
                                  }}
                                >
                                  {sub.problem_id}
                                </span>
                              )}
                              <span
                                className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px]"
                                style={{
                                  borderColor: hasSource ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                                  color: hasSource ? 'var(--fc-accent-light)' : 'var(--fc-text-muted)',
                                }}
                              >
                                {hasSource ? <FileCode2 size={10} /> : <Lock size={10} />}
                                {sub.source_origin === 'codeforces_imported'
                                  ? 'Imported'
                                  : hasSource
                                    ? 'Snapshot'
                                    : 'CF Only'}
                              </span>
                            </div>
                            <p className="mt-1 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                              {sub.programming_language} · {sub.time_consumed_millis ?? 0} ms ·{' '}
                              {sub.passed_test_count !== null ? `${sub.passed_test_count} tests · ` : ''}
                              {formatSubmissionDate(sub.creation_time_seconds)}
                            </p>
                          </div>

                          <ChevronRight
                            size={14}
                            className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                            style={{ color: 'var(--fc-text-muted)' }}
                            aria-hidden="true"
                          />
                        </button>
                      );
                    })
                  )}
                </div>
              )
            )}

            {leftTab === 'notes' && <NotesEditor problemId={activeId} />}

            {leftTab === 'runs' && (
              <RunHistoryPanel
                runs={runHistory}
                loading={runHistoryLoading}
                error={runHistoryError}
                onRestoreCode={handleRestoreSnapshot}
                onDeleteRun={handleDeleteRun}
                onClearAll={handleClearRuns}
              />
            )}
          </div>
          </section>
        )}

        {/* RESIZE HANDLE */}
        {!zenMode && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize problem and editor panes"
            onMouseDown={() => {
              draggingRef.current = true;
            }}
            className="hidden w-2 cursor-col-resize items-center justify-center transition-colors hover:bg-[var(--fc-accent-soft)] md:flex"
          >
            <div className="h-9 w-0.5 rounded-full" style={{ backgroundColor: 'var(--fc-border-strong)' }} />
          </div>
        )}

        {/* RIGHT PANE: Deep Obsidian CodeMirror 6 IDE & Sample Test Case Console */}
        <section
          aria-label="Code editor pane"
          className={[
            'flex min-h-0 flex-1 flex-col overflow-hidden rounded-[12px] border',
            mobilePane === 'editor' ? 'flex w-full' : 'hidden md:flex',
          ].join(' ')}
          style={{
            backgroundColor: 'var(--fc-bg-panel)',
            borderColor: 'var(--fc-border-strong)',
          }}
        >
          {/* Editor Toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Terminal size={14} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
              <Dropdown
                label="Programming language"
                value={language}
                options={languageOptions}
                onChange={setLanguage}
              />
              <Dropdown
                label="Indentation size"
                prefix="Indent:"
                value={indentPref}
                options={INDENT_OPTIONS}
                onChange={setIndentPref}
              />
              <Dropdown
                label="Editor font size"
                prefix="Font:"
                value={editorFontSize}
                options={FONT_SIZE_OPTIONS}
                onChange={setEditorFontSize}
              />
              <div
                className="flex items-center gap-1 rounded-[7px] border px-2 py-1"
                style={{
                  backgroundColor: 'var(--fc-bg-surface)',
                  borderColor: 'var(--fc-border)',
                }}
              >
                <Timer size={12} style={{ color: timerRunning ? 'var(--fc-accent)' : 'var(--fc-text-muted)' }} aria-hidden="true" />
                <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--fc-text-primary)' }}>
                  {formatTimerClock(timerSeconds)}
                </span>
                <button
                  type="button"
                  onClick={() => setTimerRunning((prev) => !prev)}
                  aria-label={timerRunning ? 'Pause practice timer' : 'Start practice timer'}
                  className="rounded p-0.5 transition-colors hover:bg-[var(--fc-bg-elevated)]"
                  style={{ color: 'var(--fc-text-secondary)' }}
                >
                  {timerRunning ? <Pause size={11} /> : <Play size={11} />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerSeconds(timerMode === 'countdown' ? timerGoalMinutes * 60 : 0);
                  }}
                  aria-label="Reset practice timer"
                  className="rounded p-0.5 transition-colors hover:bg-[var(--fc-bg-elevated)]"
                  style={{ color: 'var(--fc-text-muted)' }}
                >
                  <RotateCcw size={11} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTimerRunning(false);
                    if (timerMode === 'stopwatch') {
                      setTimerMode('countdown');
                      setTimerGoalMinutes(45);
                      setTimerSeconds(45 * 60);
                    } else if (timerGoalMinutes === 45) {
                      setTimerGoalMinutes(25);
                      setTimerSeconds(25 * 60);
                    } else {
                      setTimerMode('stopwatch');
                      setTimerSeconds(0);
                    }
                  }}
                  title="Cycle timer mode: Stopwatch / 45m / 25m goal"
                  className="rounded px-1 font-mono text-[10px] hover:bg-[var(--fc-bg-elevated)]"
                  style={{ color: 'var(--fc-text-muted)' }}
                >
                  {timerMode === 'stopwatch' ? 'UP' : `${timerGoalMinutes}m`}
                </button>
              </div>
              {restoreNotice && (
                <span
                  role="status"
                  className="rounded px-2 py-0.5 font-mono text-[10px]"
                  style={{
                    backgroundColor: 'var(--fc-accent-soft)',
                    color: 'var(--fc-accent-light)',
                  }}
                >
                  {restoreNotice}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Tooltip content="Toggle distraction-free Zen Editor (hides left pane)">
                <Button
                  variant={zenMode ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={zenMode}
                  onClick={() => setZenMode((prev) => !prev)}
                >
                  <span>{zenMode ? 'Exit Zen' : 'Zen'}</span>
                </Button>
              </Tooltip>
              <Tooltip content="Toggle full-screen Focus Mode (⌘⇧F)">
                <Button
                  variant={focusMode ? 'secondary' : 'ghost'}
                  size="sm"
                  aria-pressed={focusMode}
                  aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
                  onClick={() => setFocusMode((prev) => !prev)}
                >
                  {focusMode ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
                  <span className="hidden sm:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
                </Button>
              </Tooltip>
              <Tooltip content="Keyboard shortcuts (?)">
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="Keyboard shortcuts"
                  onClick={() => setShortcutsOpen((prev) => !prev)}
                >
                  <Keyboard size={12} />
                </Button>
              </Tooltip>
              {runningExec ? (
                <Button variant="secondary" size="sm" onClick={handleCancelRun}>
                  <Square size={11} />
                  <span>Cancel</span>
                </Button>
              ) : (
                <Tooltip content="Execute sample or custom test cases in remote sandbox (⌘Enter / Ctrl+Enter)">
                  <Button variant="secondary" size="sm" onClick={handleDefaultRun} disabled={!code.trim()}>
                    <Play size={12} />
                    <span>Run</span>
                  </Button>
                </Tooltip>
              )}
              <Tooltip
                content={
                  canSubmitOfficial
                    ? extensionReady
                      ? `Open Codeforces Submit pre-filled as @${verifiedHandle} (you confirm Submit on Codeforces)`
                      : `Prepare submission handoff for @${verifiedHandle} (install ForceCode Companion v0.2.0 for auto pre-fill)`
                    : 'Sign in with Codeforces (OIDC) on Dashboard to submit officially'
                }
              >
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleOfficialSubmit}
                  loading={submitBusy}
                  disabled={!canSubmitOfficial || !code.trim() || submitBusy}
                >
                  <Send size={12} />
                  <span>{submitBusy ? 'Preparing…' : 'Submit'}</span>
                </Button>
              </Tooltip>
            </div>
          </div>

          {(activeIntent || submitError) && (
            <div className="border-b px-3 py-2" style={{ borderColor: 'var(--fc-border)' }}>
              <OfficialVerdictPanel
                intent={activeIntent}
                submitError={submitError}
                prefillCompiler={prefillCompiler}
                trackingBusy={trackingBusy}
                importingSource={importingSource}
                extensionReady={extensionReady}
                onRefreshTracking={handleRefreshTracking}
                onConfirmCandidate={handleConfirmCandidate}
                onCancelTracking={handleCancelTracking}
                onReopenSubmitPage={() => {
                  if (activeIntent) void triggerExtensionPrefill(activeIntent);
                }}
                onImportOfficialSource={(submissionId) => {
                  if (!activeIntent) return;
                  void handleImportOfficialSource({
                    submission_id: submissionId,
                    problem_id: activeIntent.problem_id,
                    contest_id: activeIntent.contest_id,
                  });
                }}
                onOpenSubmissionDetail={(submissionId) => {
                  setLeftTab('submissions');
                  setSelectedSubmissionId(submissionId);
                  setSubmissionsRefreshTick((t) => t + 1);
                }}
                onDismissError={() => setSubmitError(null)}
              />
            </div>
          )}

          {/* CodeMirror 6 Editor Surface */}
          <div className="min-h-0 flex-1 overflow-hidden">
            <CodeEditor
              value={code}
              language={language}
              theme={theme}
              indentSize={indentSize}
              fontSize={Number(editorFontSize)}
              ariaLabel="Code editor"
              onChange={handleCodeChange}
              onRunShortcut={handleDefaultRun}
            />
          </div>

          {/* Multi-Sample & Custom Test Case Console */}
          <TestCaseConsole
            samples={statement?.samples ?? []}
            customCases={customCases}
            onAddCustomCase={() =>
              setCustomCases((prev) => [...prev, { input: '', output: '' }])
            }
            onUpdateCustomCase={(idx, next) =>
              setCustomCases((prev) => prev.map((c, i) => (i === idx ? next : c)))
            }
            onRemoveCustomCase={(idx) =>
              setCustomCases((prev) => prev.filter((_, i) => i !== idx))
            }
            comparisonMode={comparisonMode}
            onChangeComparisonMode={setComparisonMode}
            running={runningExec}
            lastRun={lastRun}
            runError={runError}
            codeEditedSinceRun={codeEditedSinceRun}
            privacyNotice={runtimesInfo?.privacy_notice}
            onRunCases={(casesToRun) => handleRunCases(casesToRun)}
            onCancelRun={handleCancelRun}
          />
        </section>
      </div>

      {/* Keyboard Shortcuts Reference Modal */}
      {shortcutsOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Workspace keyboard shortcuts"
          className="fixed inset-0 z-[80] flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(5, 6, 8, 0.72)' }}
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-[12px] border p-5"
            style={{
              backgroundColor: 'var(--fc-bg-panel)',
              borderColor: 'var(--fc-border-strong)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[15px] font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                Workspace Keyboard Shortcuts
              </h2>
              <button
                type="button"
                aria-label="Close shortcuts dialog"
                onClick={() => setShortcutsOpen(false)}
                className="rounded p-1 hover:bg-[var(--fc-bg-elevated)]"
                style={{ color: 'var(--fc-text-muted)' }}
              >
                <X size={15} />
              </button>
            </div>
            <div className="space-y-2 text-[12px]">
              {[
                ['⌘K / Ctrl+K', 'Open global command palette'],
                ['⌘↵ / Ctrl+↵', 'Run sample or custom test cases'],
                ['⌘/ / Ctrl+/', 'Toggle line comment in editor'],
                ['⌘⇧F / Ctrl+Shift+F', 'Toggle full-screen Focus Mode'],
                ['Tab / Shift+Tab', 'Indent or unindent selected lines'],
                ['Esc', 'Exit Zen editor or close modal'],
              ].map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between rounded-[7px] border px-3 py-1.5"
                  style={{
                    backgroundColor: 'var(--fc-bg-surface)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  <span style={{ color: 'var(--fc-text-secondary)' }}>{desc}</span>
                  <kbd
                    className="rounded border px-1.5 py-0.5 font-mono text-[10.5px]"
                    style={{
                      backgroundColor: 'var(--fc-bg-panel)',
                      borderColor: 'var(--fc-border-strong)',
                      color: 'var(--fc-accent-light)',
                    }}
                  >
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
