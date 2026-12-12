import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Database,
  Eye,
  EyeOff,
  GitBranch,
  LayoutDashboard,
  ListPlus,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Tag,
  Terminal,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  ApiError,
  getHealth,
  getProblems,
  getTags,
  syncProblems,
} from '../../api/client';
import {
  ApiContest,
  ApiHealthResponse,
  ApiProblem,
  ApiTagItem,
  ProblemSortOption,
  ProblemStatus,
  ThemeMode,
} from '../../types';
import { useBookmarks } from '../../hooks/useBookmarks';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { ComputationalSphere } from '../../components/ComputationalSphere';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { ContestFilter } from '../../components/ContestFilter';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TopicPill } from '../../components/ui/TopicPill';
import { SearchInput } from '../../components/ui/SearchInput';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { Button } from '../../components/ui/Button';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { Tooltip } from '../../components/ui/Tooltip';
import { AddToListModal } from '../../components/AddToListModal';

type DifficultyCategory =
  | 'all'
  | 'newbie'
  | 'pupil'
  | 'specialist'
  | 'expert'
  | 'cm'
  | 'master'
  | 'unrated';

const DIFFICULTY_RANGES: Record<
  Exclude<DifficultyCategory, 'all' | 'unrated'>,
  { min: number; max?: number }
> = {
  newbie: { min: 800, max: 1100 },
  pupil: { min: 1200, max: 1300 },
  specialist: { min: 1400, max: 1500 },
  expert: { min: 1600, max: 1800 },
  cm: { min: 1900, max: 2000 },
  master: { min: 2100 },
};

const DIFFICULTY_OPTIONS: DropdownOption<DifficultyCategory>[] = [
  { value: 'all', label: 'All Difficulties' },
  { value: 'newbie', label: 'Newbie (800–1100)' },
  { value: 'pupil', label: 'Pupil (1200–1300)' },
  { value: 'specialist', label: 'Specialist (1400–1500)' },
  { value: 'expert', label: 'Expert (1600–1800)' },
  { value: 'cm', label: 'Candidate Master (1900–2000)' },
  { value: 'master', label: 'Master+ (2100+)' },
  { value: 'unrated', label: 'Unrated Only' },
];

const EXACT_RATING_OPTIONS: DropdownOption<string>[] = [
  { value: 'any', label: 'Any Exact' },
  ...Array.from({ length: 28 }, (_, i) => {
    const r = String(800 + i * 100);
    return { value: r, label: r };
  }),
];

const SORT_OPTIONS: DropdownOption<ProblemSortOption>[] = [
  { value: 'solved_desc', label: 'Most solved' },
  { value: 'solved_asc', label: 'Least solved' },
  { value: 'rating_asc', label: 'Rating: Low → High' },
  { value: 'rating_desc', label: 'Rating: High → Low' },
  { value: 'name_asc', label: 'Problem name (A–Z)' },
  { value: 'newest', label: 'Newest problems' },
  { value: 'oldest', label: 'Oldest problems' },
];

type UserStatusFilter = 'all' | ProblemStatus;

const USER_STATUS_OPTIONS: DropdownOption<UserStatusFilter>[] = [
  { value: 'all', label: 'All' },
  { value: 'solved', label: 'Solved' },
  { value: 'attempted', label: 'Attempted' },
  { value: 'unsolved', label: 'Unsolved' },
];

type PageSizeOption = '25' | '50' | '100';

const PAGE_SIZE_OPTIONS: DropdownOption<PageSizeOption>[] = [
  { value: '25', label: '25 / page' },
  { value: '50', label: '50 / page' },
  { value: '100', label: '100 / page' },
];

function formatSyncTime(iso: string | null | undefined): string {
  if (!iso) return 'Never synced';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function parseNumberParam(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : null;
}

interface ProblemsPageProps {
  theme: ThemeMode;
}

export function ProblemsPage({ theme }: ProblemsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { activeHandle, dashboard } = useActiveHandle();
  const { bookmarkedIds, isBookmarked, toggleBookmark } = useBookmarks(activeHandle);
  const [listModalProblem, setListModalProblem] = useState<{ id: string; name: string } | null>(
    null,
  );

  // Derive filter & pagination state from URL search params so back-navigation restores everything
  const urlSearch = searchParams.get('search') ?? '';
  const [searchInput, setSearchInput] = useState(urlSearch);
  const debouncedSearch = useDebouncedValue(searchInput, 280);

  const rawTags = searchParams.get('tags') ?? '';
  const selectedTags = useMemo(() => {
    if (!rawTags) return [];
    return rawTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }, [rawTags]);

  const tagMode: 'and' | 'or' = searchParams.get('tag_mode') === 'and' ? 'and' : 'or';
  const difficulty = (searchParams.get('diff') as DifficultyCategory) || 'all';
  const exactRating = searchParams.get('exact') || 'any';
  const minRatingParam = parseNumberParam(searchParams.get('min'));
  const maxRatingParam = parseNumberParam(searchParams.get('max'));
  const includeUnrated = searchParams.get('unrated') !== '0';
  const contestIdParam = parseNumberParam(searchParams.get('contest'));
  const rawUserStatus = searchParams.get('user_status');
  const userStatus: UserStatusFilter =
    rawUserStatus === 'solved' || rawUserStatus === 'attempted' || rawUserStatus === 'unsolved'
      ? rawUserStatus
      : 'all';
  const sort = (searchParams.get('sort') as ProblemSortOption) || 'solved_desc';
  const rawLimit = searchParams.get('limit');
  const pageSize: PageSizeOption =
    rawLimit === '25' || rawLimit === '100' ? rawLimit : '50';
  const limitNum = Number(pageSize);
  const pageNum = Math.max(1, parseNumberParam(searchParams.get('page')) ?? 1);
  const hideTags = searchParams.get('hideTags') === '1';
  const [showcaseIdx, setShowcaseIdx] = useState(0);

  // Local UI state
  const [showAllTags, setShowAllTags] = useState(false);
  const [health, setHealth] = useState<ApiHealthResponse | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [tagsCatalog, setTagsCatalog] = useState<ApiTagItem[]>([]);
  const [problems, setProblems] = useState<ApiProblem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [problemsError, setProblemsError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Sync local searchInput when URL changes externally (e.g. Reset Filters or Back button)
  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  // Persist current query string for Workspace "← Back to Problems" navigation
  useEffect(() => {
    const qs = searchParams.toString();
    window.sessionStorage.setItem('fc_problems_query', qs ? `?${qs}` : '');
  }, [searchParams]);

  const updateParams = useCallback(
    (mutate: (next: URLSearchParams) => void, resetPage = true) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          mutate(next);
          if (resetPage) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  // Commit debounced search to URL
  useEffect(() => {
    const trimmed = debouncedSearch.trim();
    if (trimmed === urlSearch.trim()) return;
    updateParams((next) => {
      if (trimmed) next.set('search', trimmed);
      else next.delete('search');
    });
  }, [debouncedSearch, urlSearch, updateParams]);

  // Compute effective rating filter sent to FastAPI
  const effectiveRatingQuery = useMemo(() => {
    if (difficulty === 'unrated') {
      return { onlyUnrated: true, minRating: null, maxRating: null, includeUnrated: true };
    }
    if (exactRating !== 'any') {
      const r = Number(exactRating);
      return { onlyUnrated: false, minRating: r, maxRating: r, includeUnrated: false };
    }
    if (minRatingParam !== null || maxRatingParam !== null) {
      return {
        onlyUnrated: false,
        minRating: minRatingParam,
        maxRating: maxRatingParam,
        includeUnrated,
      };
    }
    if (difficulty !== 'all') {
      const range = DIFFICULTY_RANGES[difficulty];
      return {
        onlyUnrated: false,
        minRating: range.min,
        maxRating: range.max ?? null,
        includeUnrated: false,
      };
    }
    return { onlyUnrated: false, minRating: null, maxRating: null, includeUnrated };
  }, [difficulty, exactRating, minRatingParam, maxRatingParam, includeUnrated]);

  // Load health & tags catalog
  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then((res) => {
        setHealth(res);
        setHealthError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setHealth(null);
        setHealthError(
          err instanceof Error ? err.message : 'Unable to connect to ForceCode backend.',
        );
      });

    getTags(controller.signal)
      .then((items) => setTagsCatalog(items))
      .catch(() => {
        // Handled cleanly if backend is offline
      });

    return () => controller.abort();
  }, [reloadTick]);

  // Fetch paginated problems from FastAPI + SQLite (cancelling stale requests)
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setProblemsError(null);

    const offset = (pageNum - 1) * limitNum;
    getProblems(
      {
        search: urlSearch,
        tags: selectedTags,
        tagMode,
        minRating: effectiveRatingQuery.minRating,
        maxRating: effectiveRatingQuery.maxRating,
        includeUnrated: effectiveRatingQuery.includeUnrated,
        onlyUnrated: effectiveRatingQuery.onlyUnrated,
        contestId: contestIdParam,
        handle: activeHandle || null,
        userStatus: activeHandle ? userStatus : 'all',
        sort,
        limit: limitNum,
        offset,
      },
      controller.signal,
    )
      .then((res) => {
        setProblems(res.items);
        setTotal(res.total);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setProblems([]);
        setTotal(0);
        setProblemsError(
          err instanceof Error ? err.message : 'Failed to load problems from backend.',
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    urlSearch,
    selectedTags,
    tagMode,
    effectiveRatingQuery,
    contestIdParam,
    activeHandle,
    userStatus,
    sort,
    limitNum,
    pageNum,
    reloadTick,
  ]);

  const handleManualSync = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const res = await syncProblems();
      setSyncMessage({
        type: 'ok',
        text: `Synced ${res.problems_imported.toLocaleString()} problems across ${res.contests_synced.toLocaleString()} contests.`,
      });
      setReloadTick((t) => t + 1);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Codeforces sync failed. Existing cached database was preserved.';
      setSyncMessage({
        type: 'error',
        text:
          health && health.problems_count > 0
            ? `${msg} Cached database (${health.problems_count.toLocaleString()} problems) remains available.`
            : msg,
      });
      setReloadTick((t) => t + 1);
    } finally {
      setSyncing(false);
    }
  };

  const toggleTag = (tag: string) => {
    updateParams((next) => {
      const current = new Set(selectedTags);
      if (current.has(tag)) current.delete(tag);
      else current.add(tag);
      if (current.size === 0) next.delete('tags');
      else next.set('tags', Array.from(current).join(','));
    });
  };

  const resetFilters = () => {
    setSearchInput('');
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams();
        if (prev.get('hideTags') === '1') next.set('hideTags', '1');
        return next;
      },
      { replace: true },
    );
  };

  const hasActiveFilters =
    Boolean(urlSearch.trim()) ||
    selectedTags.length > 0 ||
    difficulty !== 'all' ||
    exactRating !== 'any' ||
    minRatingParam !== null ||
    maxRatingParam !== null ||
    !includeUnrated ||
    contestIdParam !== null ||
    userStatus !== 'all' ||
    sort !== 'solved_desc';

  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const safePage = Math.min(pageNum, totalPages);
  const rangeStart = total === 0 ? 0 : (safePage - 1) * limitNum + 1;
  const rangeEnd = Math.min(total, safePage * limitNum);

  const primaryTags = useMemo(() => {
    if (tagsCatalog.length > 0) return tagsCatalog.slice(0, 9);
    return [];
  }, [tagsCatalog]);

  const extraTags = useMemo(() => {
    if (tagsCatalog.length <= 9) return [];
    return tagsCatalog.slice(9);
  }, [tagsCatalog]);

  const isBackendOnline = health !== null && !healthError;

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col px-4 pt-3 pb-9 sm:px-6 lg:px-[42px]">
      {/* Hero Composition with Computational Particle Sphere */}
      <section className="relative isolate flex min-h-[280px] items-center overflow-hidden px-1 py-8 sm:min-h-[305px] sm:px-3">
        <div
          className="pointer-events-none absolute top-0 -right-1 z-0 h-full w-[88%] opacity-35 sm:w-[62%] sm:opacity-60 lg:w-[49%] lg:opacity-90"
          style={{
            maskImage: 'linear-gradient(90deg, transparent, black 20%, black 85%, transparent)',
            WebkitMaskImage: 'linear-gradient(90deg, transparent, black 20%, black 85%, transparent)',
          }}
        >
          <ComputationalSphere theme={theme} />
          <div
            className="absolute right-5 bottom-4 font-mono text-[9px] tracking-[1.6px]"
            style={{ color: 'var(--fc-accent)', opacity: 0.68 }}
          >
            FIG 01 / COMPUTATIONAL FIELD
          </div>
        </div>

        <div className="relative z-10 max-w-[680px]">
          <div
            className="flex items-center gap-2.5 font-mono text-[10px] tracking-[2.3px]"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            <i
              className="fc-dot-pulse inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--fc-accent)' }}
            />
            <span>THE COMPETITIVE PROGRAMMING WORKSPACE</span>
          </div>

          <h1
            className="font-display mt-5 mb-4 text-[clamp(42px,5.8vw,78px)] leading-[0.99] font-bold tracking-[-0.07em]"
            style={{ color: 'var(--fc-text-primary)' }}
          >
            Think deeper.
            <span className="fc-hero-gradient block">Code stronger.</span>
          </h1>

          <p
            className="max-w-[490px] text-[14px] leading-[1.7] sm:text-[15px]"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            One problem at a time. Master algorithms, sharpen your intuition, and engineer your
            edge.
          </p>

          <div
            className="mt-6 flex items-center gap-4 font-mono text-[10px] tracking-[0.6px] sm:gap-5"
            style={{ color: 'var(--fc-text-muted)' }}
          >
            <span>
              <b className="font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                01
              </b>{' '}
              / THINK
            </span>
            <span>—</span>
            <span>
              <b className="font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                02
              </b>{' '}
              / SOLVE
            </span>
            <span>—</span>
            <span>
              <b className="font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                03
              </b>{' '}
              / EVOLVE
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <a
              href="#problemset-section"
              className="fc-focus inline-flex items-center gap-2 rounded-[9px] border px-4 py-2 text-[12.5px] font-semibold transition-all duration-150 hover:brightness-110 active:scale-[0.98]"
              style={{
                background: 'linear-gradient(135deg, var(--fc-accent-light), var(--fc-accent) 45%, var(--fc-accent-deep))',
                borderColor: 'rgba(255, 219, 159, 0.4)',
                color: 'var(--fc-accent-fg)',
                boxShadow: '0 6px 22px rgba(255, 154, 54, 0.22)',
              }}
            >
              <Play size={13} aria-hidden="true" />
              <span>Start Practicing</span>
            </a>
            <Link
              to="/dashboard"
              className="fc-focus inline-flex items-center gap-2 rounded-[9px] border px-3.5 py-2 text-[12.5px] font-medium transition-colors hover:border-[var(--fc-border-amber)]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                borderColor: 'var(--fc-border-strong)',
                color: 'var(--fc-text-primary)',
              }}
            >
              <LayoutDashboard size={13} aria-hidden="true" />
              <span>Dashboard</span>
            </Link>
            <Link
              to="/skills"
              className="fc-focus inline-flex items-center gap-1.5 rounded-[9px] border px-3 py-2 text-[12px] font-medium transition-colors hover:border-[var(--fc-border-amber)]"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-secondary)',
              }}
            >
              <GitBranch size={13} aria-hidden="true" />
              <span>Skill Tree</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Three Real Phase 3 Statistics Cards */}
      <section className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <SurfaceCard as="article" className="min-h-[112px] px-[22px] py-5">
          <Database
            size={18}
            className="absolute top-5 right-5"
            style={{ color: 'var(--fc-accent)', opacity: 0.8 }}
            aria-hidden="true"
          />
          <div
            className="text-[10px] font-semibold tracking-[1.1px] uppercase"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            CACHED PROBLEMS
          </div>
          <div className="font-display mt-2 mb-0.5 text-[29px] leading-none font-semibold tracking-[-1px]">
            {health ? <AnimatedCounter value={health.problems_count} /> : '—'}
          </div>
          <div className="mt-1.5 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
            {health
              ? `${health.contests_count.toLocaleString()} contests in SQLite`
              : 'Waiting for FastAPI backend'}
          </div>
        </SurfaceCard>

        <SurfaceCard as="article" className="min-h-[112px] px-[22px] py-5">
          {isBackendOnline ? (
            <Wifi
              size={18}
              className="absolute top-5 right-5"
              style={{ color: 'var(--fc-success)' }}
              aria-hidden="true"
            />
          ) : (
            <WifiOff
              size={18}
              className="absolute top-5 right-5"
              style={{ color: 'var(--fc-danger)' }}
              aria-hidden="true"
            />
          )}
          <div
            className="text-[10px] font-semibold tracking-[1.1px] uppercase"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            CODEFORCES SYNC
          </div>
          <div className="font-display mt-2 mb-0.5 text-[23px] leading-none font-semibold tracking-[-0.5px]">
            {isBackendOnline ? 'Connected' : 'Backend Offline'}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
            <span className="truncate">
              {health ? `Last sync: ${formatSyncTime(health.last_synced_at)}` : 'Port 8000 unreachable'}
            </span>
            <Button
              variant="secondary"
              size="sm"
              loading={syncing}
              disabled={syncing || !isBackendOnline}
              onClick={handleManualSync}
            >
              <RefreshCw size={11} />
              <span>{syncing ? 'Syncing' : 'Sync'}</span>
            </Button>
          </div>
        </SurfaceCard>

        <SurfaceCard as="article" className="min-h-[112px] px-[22px] py-5">
          <Bookmark
            size={18}
            className="absolute top-5 right-5"
            style={{ color: 'var(--fc-accent)', opacity: 0.8 }}
            aria-hidden="true"
          />
          <div
            className="text-[10px] font-semibold tracking-[1.1px] uppercase"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            {dashboard ? 'PERSONAL PROGRESS' : 'BOOKMARKED PROBLEMS'}
          </div>
          <div className="font-display mt-2 mb-0.5 text-[29px] leading-none font-semibold tracking-[-1px]">
            {dashboard
              ? `${dashboard.summary.total_solved}`
              : String(bookmarkedIds.length).padStart(2, '0')}
            {dashboard && (
              <small className="ml-1.5 font-sans text-[12px] font-normal tracking-normal" style={{ color: 'var(--fc-text-secondary)' }}>
                solved
              </small>
            )}
          </div>
          <div className="mt-1.5 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
            {dashboard
              ? `${dashboard.summary.total_attempted} attempted · ${bookmarkedIds.length} bookmarked`
              : 'Saved locally · sync handle on Dashboard'}
          </div>
        </SurfaceCard>
      </section>

      {/* Interactive Feature Showcase Strip */}
      <SurfaceCard as="section" interactive={false} className="mb-7 p-4">
        <div className="grid grid-cols-1 items-center gap-4 lg:grid-cols-12">
          <div className="flex flex-wrap gap-1.5 lg:col-span-5 lg:flex-col">
            {[
              {
                title: 'CodeMirror 6 Split IDE & Focus Mode',
                tag: 'WORKSPACE',
                icon: <Terminal size={13} style={{ color: 'var(--fc-accent)' }} />,
              },
              {
                title: 'Verified OIDC & Companion Handoff',
                tag: 'SUBMISSIONS',
                icon: <ShieldCheck size={13} style={{ color: '#3ecf8e' }} />,
              },
              {
                title: 'Interactive DSA Skill Tree & 16 Plans',
                tag: 'CURRICULUM',
                icon: <Sparkles size={13} style={{ color: 'var(--fc-accent-light)' }} />,
              },
            ].map((item, idx) => {
              const active = showcaseIdx === idx;
              return (
                <button
                  key={item.tag}
                  type="button"
                  onClick={() => setShowcaseIdx(idx)}
                  className="fc-focus flex items-center justify-between gap-2 rounded-[9px] border px-3 py-2 text-left text-[12px] transition-all"
                  style={{
                    backgroundColor: active ? 'var(--fc-accent-soft)' : 'rgba(255,255,255,0.015)',
                    borderColor: active ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                    color: active ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                  }}
                >
                  <span className="inline-flex items-center gap-2 font-medium">
                    {item.icon}
                    {item.title}
                  </span>
                  <span className="font-mono text-[9.5px]" style={{ color: 'var(--fc-text-muted)' }}>
                    {item.tag}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="flex flex-col justify-between gap-3 rounded-[11px] border p-4 lg:col-span-7"
            style={{
              backgroundColor: 'var(--fc-bg-editor)',
              borderColor: 'var(--fc-border)',
            }}
          >
            {(() => {
              const activeCard = [
                {
                  label: 'IDE & SANDBOX',
                  headline: 'LeetCode-caliber split workspace backed by real Codeforces telemetry.',
                  body: 'Write C++17, C++20, Python 3, PyPy 3, or Java with CodeMirror 6 folding, sample/custom diffing, Focus Mode timer, and private notes.',
                  to: '/workspace/1850E',
                  cta: 'Launch Workspace',
                },
                {
                  label: 'OFFICIAL OIDC + SUBMISSIONS',
                  headline: 'Zero cookie theft. User-confirmed Codeforces submission tracking.',
                  body: 'Verify your identity via Codeforces OIDC, hand off forms safely through ForceCode Companion, and sync ratings, heatmaps, and solved counts.',
                  to: '/dashboard',
                  cta: 'Connect Codeforces',
                },
                {
                  label: 'SKILL TREE + CMD+K',
                  headline: 'Structured graph from Implementation to Trees, DP & Game Theory.',
                  body: 'Trace 14 prerequisite nodes, 16 verified study plans, spaced-repetition reviews, and press Cmd+K anytime to jump across everything.',
                  to: '/skills',
                  cta: 'Explore Skill Tree',
                },
              ][showcaseIdx];
              return (
                <>
                  <div>
                    <span className="font-mono text-[9.5px] tracking-[1.4px]" style={{ color: 'var(--fc-accent)' }}>
                      {activeCard.label}
                    </span>
                    <h2 className="font-display mt-1 text-[17px] font-bold">{activeCard.headline}</h2>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                      {activeCard.body}
                    </p>
                  </div>
                  <div className="flex items-center justify-between pt-1 font-mono text-[10.5px]">
                    <span style={{ color: 'var(--fc-text-muted)' }}>
                      16 Study Tracks · 5 Languages · Press ⌘K anywhere
                    </span>
                    <Link
                      to={activeCard.to}
                      className="inline-flex items-center gap-1 font-semibold underline hover:text-[var(--fc-accent)]"
                      style={{ color: 'var(--fc-accent-light)' }}
                    >
                      <span>{activeCard.cta}</span>
                      <ChevronRight size={12} />
                    </Link>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      </SurfaceCard>

      <div id="problemset-section" />

      {/* Sync Result / Error Alert */}
      {syncMessage && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2 text-[12px]"
          style={{
            backgroundColor:
              syncMessage.type === 'ok' ? 'rgba(88, 185, 138, 0.08)' : 'rgba(239, 83, 80, 0.1)',
            borderColor:
              syncMessage.type === 'ok' ? 'rgba(88, 185, 138, 0.35)' : 'rgba(239, 83, 80, 0.35)',
            color: 'var(--fc-text-primary)',
          }}
        >
          <span>{syncMessage.text}</span>
          <button
            type="button"
            onClick={() => setSyncMessage(null)}
            className="cursor-pointer font-mono text-[10px] underline"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Problemset Section */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <h2 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.7px]">
              Problemset
            </h2>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
              {activeHandle
                ? `Real Codeforces problem bank with synced progress for ${activeHandle}.`
                : 'Real Codeforces problem bank cached in SQLite. Connect a handle on Dashboard for personal status.'}
            </p>
          </div>
          <span className="font-mono text-[10px] tracking-wide" style={{ color: 'var(--fc-text-muted)' }}>
            {total.toLocaleString()} MATCHING PROBLEMS
          </span>
        </div>

        {/* Multi-Tag Filter Row + AND/OR Mode */}
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Topic filters">
            <TopicPill
              label="All topics"
              active={selectedTags.length === 0}
              onClick={() =>
                updateParams((next) => {
                  next.delete('tags');
                })
              }
            />
            {primaryTags.map((item) => (
              <TopicPill
                key={item.tag}
                label={`${item.tag} (${item.count})`}
                active={selectedTags.includes(item.tag)}
                onClick={() => toggleTag(item.tag)}
              />
            ))}

            {extraTags.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setShowAllTags((v) => !v)}
                aria-expanded={showAllTags}
              >
                <Tag size={12} />
                <span>{showAllTags ? 'Fewer tags' : `All tags (${tagsCatalog.length})`}</span>
              </Button>
            )}

            {selectedTags.length >= 2 && (
              <button
                type="button"
                onClick={() =>
                  updateParams((next) => {
                    next.set('tag_mode', tagMode === 'or' ? 'and' : 'or');
                  })
                }
                aria-label="Toggle multi-tag match mode"
                className="fc-focus cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[10px] font-semibold uppercase transition-colors"
                style={{
                  backgroundColor: 'var(--fc-accent-soft)',
                  borderColor: 'var(--fc-accent-border)',
                  color: 'var(--fc-accent-light)',
                }}
              >
                Match: {tagMode === 'and' ? 'ALL (AND)' : 'ANY (OR)'}
              </button>
            )}
          </div>

          {showAllTags && extraTags.length > 0 && (
            <div
              className="flex flex-wrap gap-1.5 rounded-[10px] border p-3"
              style={{
                backgroundColor: 'var(--fc-bg-surface)',
                borderColor: 'var(--fc-border)',
              }}
            >
              {extraTags.map((item) => (
                <TopicPill
                  key={item.tag}
                  label={`${item.tag} (${item.count})`}
                  active={selectedTags.includes(item.tag)}
                  onClick={() => toggleTag(item.tag)}
                />
              ))}
            </div>
          )}
        </div>

        {/* Glossy Problem Table & Interactive Toolbar */}
        <div
          className="overflow-hidden rounded-[12px] border backdrop-blur-[12px]"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border-strong)',
          }}
        >
          {/* Row 1: Search, Difficulty, Exact Rating, Contest, Sort */}
          <div
            className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3"
            style={{ borderColor: 'var(--fc-border)' }}
          >
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <SearchInput
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search problem ID or title"
                aria-label="Search problems"
                enableGlobalShortcut
                className="min-w-[220px] flex-1 sm:max-w-[260px]"
              />

              <Dropdown
                label="Filter by difficulty"
                prefix="Tier:"
                value={difficulty}
                options={DIFFICULTY_OPTIONS}
                onChange={(val) =>
                  updateParams((next) => {
                    if (val === 'all') next.delete('diff');
                    else next.set('diff', val);
                    next.delete('exact');
                    next.delete('min');
                    next.delete('max');
                  })
                }
              />

              <Dropdown
                label="Filter by exact rating"
                prefix="Exact:"
                value={exactRating}
                options={EXACT_RATING_OPTIONS}
                onChange={(val) =>
                  updateParams((next) => {
                    if (val === 'any') next.delete('exact');
                    else {
                      next.set('exact', val);
                      next.delete('diff');
                      next.delete('min');
                      next.delete('max');
                    }
                  })
                }
              />

              <ContestFilter
                selectedContestId={contestIdParam}
                onSelect={(contest: ApiContest | null) =>
                  updateParams((next) => {
                    if (contest) next.set('contest', String(contest.id));
                    else next.delete('contest');
                  })
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Dropdown
                label="Sort problems"
                value={sort}
                options={SORT_OPTIONS}
                onChange={(val) =>
                  updateParams((next) => {
                    if (val === 'solved_desc') next.delete('sort');
                    else next.set('sort', val);
                  })
                }
              />

              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  updateParams(
                    (next) => {
                      if (hideTags) next.delete('hideTags');
                      else next.set('hideTags', '1');
                    },
                    false,
                  )
                }
                aria-pressed={hideTags}
                style={
                  hideTags
                    ? {
                        background: 'var(--fc-accent-soft)',
                        borderColor: 'var(--fc-accent-border)',
                        color: 'var(--fc-accent-light)',
                      }
                    : undefined
                }
              >
                {hideTags ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{hideTags ? 'Tags Hidden' : 'Hide Tags'}</span>
              </Button>
            </div>
          </div>

          {/* Row 2: Custom Min/Max Rating, Unrated Toggle, Disabled Phase 4 Status, Reset Filters */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-[11px]"
            style={{
              borderColor: 'var(--fc-border)',
              backgroundColor: 'rgba(255, 255, 255, 0.012)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--fc-text-secondary)' }}>
                <span className="font-mono text-[10px]">Min:</span>
                <input
                  type="number"
                  min={0}
                  max={4000}
                  step={100}
                  placeholder="800"
                  aria-label="Minimum rating"
                  value={minRatingParam ?? ''}
                  onChange={(e) =>
                    updateParams((next) => {
                      const val = e.target.value.trim();
                      if (val) {
                        next.set('min', val);
                        next.delete('diff');
                        next.delete('exact');
                      } else {
                        next.delete('min');
                      }
                    })
                  }
                  className="fc-focus w-16 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.03)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                />
              </label>

              <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--fc-text-secondary)' }}>
                <span className="font-mono text-[10px]">Max:</span>
                <input
                  type="number"
                  min={0}
                  max={4000}
                  step={100}
                  placeholder="3500"
                  aria-label="Maximum rating"
                  value={maxRatingParam ?? ''}
                  onChange={(e) =>
                    updateParams((next) => {
                      const val = e.target.value.trim();
                      if (val) {
                        next.set('max', val);
                        next.delete('diff');
                        next.delete('exact');
                      } else {
                        next.delete('max');
                      }
                    })
                  }
                  className="fc-focus w-16 rounded border px-2 py-1 font-mono text-[11px] outline-none"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.03)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                />
              </label>

              <button
                type="button"
                disabled={difficulty === 'unrated' || exactRating !== 'any'}
                onClick={() =>
                  updateParams((next) => {
                    if (includeUnrated) next.set('unrated', '0');
                    else next.delete('unrated');
                  })
                }
                aria-pressed={includeUnrated}
                className="fc-focus cursor-pointer rounded-[6px] border px-2.5 py-1 text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  backgroundColor: includeUnrated ? 'rgba(255,255,255,0.03)' : 'var(--fc-accent-soft)',
                  borderColor: includeUnrated ? 'var(--fc-border)' : 'var(--fc-accent-border)',
                  color: includeUnrated ? 'var(--fc-text-secondary)' : 'var(--fc-accent-light)',
                }}
              >
                {includeUnrated ? 'Including Unrated' : 'Excluding Unrated'}
              </button>

              {activeHandle ? (
                <Dropdown
                  label="Filter by personal status"
                  prefix="Status:"
                  value={userStatus}
                  options={USER_STATUS_OPTIONS}
                  onChange={(val) =>
                    updateParams((next) => {
                      if (val === 'all') next.delete('user_status');
                      else next.set('user_status', val);
                    })
                  }
                />
              ) : (
                <Tooltip content="Connect & sync a Codeforces handle on Dashboard to filter by personal status">
                  <button
                    type="button"
                    disabled
                    aria-label="User status filter unavailable until handle synced"
                    className="cursor-not-allowed rounded-[6px] border px-2.5 py-1 font-mono text-[10px] opacity-55"
                    style={{
                      borderColor: 'var(--fc-border)',
                      color: 'var(--fc-text-muted)',
                    }}
                  >
                    Status: Connect Handle
                  </button>
                </Tooltip>
              )}
            </div>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters}>
                <RotateCcw size={12} />
                <span>Reset Filters</span>
              </Button>
            )}
          </div>

          {/* Table / Loading / Explicit Error / Empty State */}
          <div className="overflow-x-auto">
            {problemsError ? (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-10 text-center">
                <AlertTriangle size={22} style={{ color: 'var(--fc-danger)' }} aria-hidden="true" />
                <p className="font-display text-[15px] font-semibold">
                  Could not load problems from backend
                </p>
                <p className="max-w-md text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                  {problemsError}
                </p>
                <Button variant="secondary" size="sm" onClick={() => setReloadTick((t) => t + 1)}>
                  <RefreshCw size={12} />
                  <span>Retry</span>
                </Button>
              </div>
            ) : loading ? (
              <LoadingSkeleton rows={8} />
            ) : problems.length === 0 ? (
              <EmptyState
                title={
                  health && health.problems_count === 0
                    ? 'Problem bank cache is empty'
                    : 'No matching problems'
                }
                description={
                  health && health.problems_count === 0
                    ? 'Click Sync Codeforces to import problem metadata from the official Codeforces API.'
                    : 'No problems in the SQLite cache match your current search or filter criteria.'
                }
                action={
                  health && health.problems_count === 0 ? (
                    <Button variant="primary" size="sm" loading={syncing} onClick={handleManualSync}>
                      Sync Codeforces
                    </Button>
                  ) : (
                    <Button variant="secondary" size="sm" onClick={resetFilters}>
                      Reset filters
                    </Button>
                  )
                }
              />
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr
                    className="border-b text-[9px] font-semibold tracking-[1px] uppercase"
                    style={{
                      borderColor: 'var(--fc-border)',
                      backgroundColor: 'rgba(255, 255, 255, 0.015)',
                      color: 'var(--fc-text-muted)',
                    }}
                  >
                    <th className="w-16 px-4 py-3">USER</th>
                    <th className="w-24 px-3 py-3">ID</th>
                    <th className="px-3 py-3">PROBLEM</th>
                    <th className="w-24 px-3 py-3">RATING</th>
                    <th className="hidden px-3 py-3 md:table-cell">TOPICS</th>
                    <th className="hidden w-32 px-3 py-3 text-right sm:table-cell">
                      GLOBAL SOLVED
                    </th>
                    <th className="w-16 px-4 py-3 text-center">SAVE</th>
                  </tr>
                </thead>
                <tbody>
                  {problems.map((problem) => {
                    const bookmarked = isBookmarked(problem.problem_id);
                    return (
                      <tr
                        key={problem.problem_id}
                        className="border-b transition-colors duration-150 last:border-b-0"
                        style={{ borderColor: 'var(--fc-border)' }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = 'var(--fc-bg-hover)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <td className="px-4 py-3">
                          {problem.user_status !== null ? (
                            <StatusBadge status={problem.user_status} />
                          ) : (
                            <span
                              title="Connect a handle on Dashboard to view personal status"
                              className="font-mono text-[12px]"
                              style={{ color: 'var(--fc-text-muted)' }}
                            >
                              —
                            </span>
                          )}
                        </td>
                        <td
                          className="px-3 py-3 font-mono text-[10px]"
                          style={{ color: 'var(--fc-text-muted)' }}
                        >
                          {problem.problem_id}
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              to={`/workspace/${problem.problem_id}`}
                              className="fc-focus rounded font-medium transition-colors hover:text-[var(--fc-accent)]"
                              style={{ color: 'var(--fc-text-primary)' }}
                            >
                              {problem.name}
                            </Link>
                            {problem.user_attempts !== null && problem.user_attempts > 0 && (
                              <span
                                className="font-mono text-[10px]"
                                style={{ color: 'var(--fc-text-muted)' }}
                              >
                                ({problem.user_attempts} {problem.user_attempts === 1 ? 'try' : 'tries'})
                              </span>
                            )}
                          </div>
                          {problem.contest_name && (
                            <p
                              className="mt-0.5 line-clamp-1 text-[10px]"
                              style={{ color: 'var(--fc-text-muted)' }}
                            >
                              {problem.contest_name}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <RatingBadge rating={problem.rating} />
                        </td>
                        <td className="hidden px-3 py-3 md:table-cell">
                          {hideTags ? (
                            <span
                              className="font-mono text-[10px] italic"
                              style={{ color: 'var(--fc-text-muted)' }}
                            >
                              Tags hidden (spoiler-free)
                            </span>
                          ) : problem.tags.length === 0 ? (
                            <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                              No tags
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {problem.tags.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded-[4px] px-1.5 py-0.5 text-[10px]"
                                  style={{
                                    backgroundColor: 'rgba(255, 255, 255, 0.04)',
                                    color: 'var(--fc-text-secondary)',
                                  }}
                                >
                                  {tag}
                                </span>
                              ))}
                              {problem.tags.length > 3 && (
                                <span
                                  className="font-mono text-[10px]"
                                  style={{ color: 'var(--fc-text-muted)' }}
                                >
                                  +{problem.tags.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td
                          className="hidden px-3 py-3 text-right font-mono text-[11px] sm:table-cell"
                          style={{ color: 'var(--fc-text-secondary)' }}
                        >
                          {problem.solved_count.toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleBookmark(problem.problem_id)}
                              aria-label={`Bookmark ${problem.name}`}
                              aria-pressed={bookmarked}
                              className="fc-focus inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-transform duration-150 active:scale-90"
                              style={{
                                color: bookmarked ? 'var(--fc-accent)' : 'var(--fc-text-muted)',
                              }}
                            >
                              <span aria-hidden="true" className="text-[14px] leading-none">
                                {bookmarked ? '◆' : '◇'}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setListModalProblem({ id: problem.problem_id, name: problem.name })
                              }
                              aria-label={`Add ${problem.name} to list`}
                              title="Add to custom study list"
                              className="fc-focus inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-colors hover:text-[var(--fc-accent)]"
                              style={{ color: 'var(--fc-text-muted)' }}
                            >
                              <ListPlus size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* Pagination Footer */}
          {!problemsError && total > 0 && (
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-[11px]"
              style={{
                borderColor: 'var(--fc-border)',
                backgroundColor: 'rgba(255, 255, 255, 0.015)',
              }}
            >
              <div className="flex items-center gap-3">
                <span className="font-mono" style={{ color: 'var(--fc-text-secondary)' }}>
                  Showing {rangeStart.toLocaleString()}–{rangeEnd.toLocaleString()} of{' '}
                  {total.toLocaleString()}
                </span>
                <Dropdown
                  label="Problems per page"
                  value={pageSize}
                  options={PAGE_SIZE_OPTIONS}
                  onChange={(val) =>
                    updateParams((next) => {
                      if (val === '50') next.delete('limit');
                      else next.set('limit', val);
                    })
                  }
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage <= 1 || loading}
                  onClick={() =>
                    updateParams(
                      (next) => {
                        const target = safePage - 1;
                        if (target <= 1) next.delete('page');
                        else next.set('page', String(target));
                      },
                      false,
                    )
                  }
                  aria-label="Previous page"
                >
                  <ChevronLeft size={13} />
                  <span>Prev</span>
                </Button>

                <span
                  className="px-2 font-mono text-[11px]"
                  style={{ color: 'var(--fc-text-secondary)' }}
                >
                  Page {safePage} / {totalPages.toLocaleString()}
                </span>

                <Button
                  variant="secondary"
                  size="sm"
                  disabled={safePage >= totalPages || loading}
                  onClick={() =>
                    updateParams(
                      (next) => {
                        next.set('page', String(safePage + 1));
                      },
                      false,
                    )
                  }
                  aria-label="Next page"
                >
                  <span>Next</span>
                  <ChevronRight size={13} />
                </Button>
              </div>
            </div>
          )}
        </div>
      </section>

      {listModalProblem && (
        <AddToListModal
          problemId={listModalProblem.id}
          problemName={listModalProblem.name}
          activeHandle={activeHandle}
          onClose={() => setListModalProblem(null)}
        />
      )}

      {/* Footer */}
      <footer
        className="mt-6 flex items-center justify-between gap-3 px-0.5 font-mono text-[9px] tracking-[0.7px]"
        style={{ color: 'var(--fc-text-muted)' }}
      >
        <span className="inline-flex items-center gap-1.5">
          <i
            className="fc-dot-pulse inline-block h-1 w-1 rounded-full"
            style={{ backgroundColor: 'var(--fc-accent)' }}
          />
          FORCECODE / PHASE 3 REAL PROBLEM BANK
        </span>
        <span>BEYOND BRUTE FORCE.</span>
      </footer>
    </div>
  );
}
