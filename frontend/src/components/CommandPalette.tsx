import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Compass,
  FileText,
  GitBranch,
  History,
  Keyboard,
  Moon,
  Search,
  Sparkles,
  Sun,
  Terminal,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  getBookmarks,
  getCuratedStudyPlans,
  getCustomLists,
  getProblems,
  getUserSubmissions,
  listNoteSummaries,
} from '../api/client';
import { useActiveHandle } from '../hooks/useActiveHandle';
import { useOptionalAuth } from '../hooks/useAuth';
import { ThemeMode } from '../types';

export interface CommandPaletteItem {
  id: string;
  group: 'Action' | 'Page' | 'Problem' | 'Study Plan' | 'Bookmark' | 'Note' | 'Submission';
  title: string;
  subtitle?: string;
  shortcut?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

function getRecentSearchesKey(ownerKey: string): string {
  return `fc_cmdk_recent_${ownerKey}`;
}

export function CommandPalette({ open, onClose, theme, onToggleTheme }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { activeHandle } = useActiveHandle();
  const { ownerKey, authenticated, session } = useOptionalAuth();

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [recentQueries, setRecentQueries] = useState<string[]>([]);
  const [problemHits, setProblemHits] = useState<CommandPaletteItem[]>([]);
  const [studyPlanHits, setStudyPlanHits] = useState<CommandPaletteItem[]>([]);
  const [bookmarkHits, setBookmarkHits] = useState<CommandPaletteItem[]>([]);
  const [noteHits, setNoteHits] = useState<CommandPaletteItem[]>([]);
  const [submissionHits, setSubmissionHits] = useState<CommandPaletteItem[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);

  const go = useCallback(
    (to: string, label?: string) => {
      if (label && query.trim()) {
        const next = [query.trim(), ...recentQueries.filter((r) => r !== query.trim())].slice(0, 5);
        setRecentQueries(next);
        try {
          window.localStorage.setItem(getRecentSearchesKey(ownerKey), JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
      }
      onClose();
      navigate(to);
    },
    [navigate, onClose, ownerKey, query, recentQueries],
  );

  // Load recent searches scoped by ownerKey
  useEffect(() => {
    if (!open) return;
    try {
      const raw = window.localStorage.getItem(getRecentSearchesKey(ownerKey));
      const parsed = raw ? JSON.parse(raw) : [];
      setRecentQueries(Array.isArray(parsed) ? parsed.slice(0, 5) : []);
    } catch {
      setRecentQueries([]);
    }
    setQuery('');
    setSelectedIdx(0);
    window.setTimeout(() => inputRef.current?.focus(), 20);
  }, [open, ownerKey]);

  // Load initial local/cached study plans, bookmarks, notes, and recent submissions when opened
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const lookupHandle = activeHandle || (authenticated ? session?.account?.handle : null) || null;

    getCuratedStudyPlans(lookupHandle, controller.signal)
      .then((res) => {
        setStudyPlanHits(
          res.items.map((p) => ({
            id: `plan:${p.id}`,
            group: 'Study Plan',
            title: p.title,
            subtitle: `${p.level} · ${p.solved_count}/${p.problem_count} solved`,
            onSelect: () => go(`/study-plans?plan=${encodeURIComponent(p.id)}`, p.title),
          })),
        );
      })
      .catch(() => {});

    getCustomLists(lookupHandle, controller.signal)
      .then((res) => {
        if (res.items.length > 0) {
          setStudyPlanHits((prev) => [
            ...prev,
            ...res.items.map((l) => ({
              id: `customlist:${l.id}`,
              group: 'Study Plan' as const,
              title: l.title,
              subtitle: `Custom Sheet · ${l.item_count} problems`,
              onSelect: () => go('/study-plans', l.title),
            })),
          ]);
        }
      })
      .catch(() => {});

    getBookmarks({ handle: lookupHandle }, controller.signal)
      .then((res) => {
        setBookmarkHits(
          res.items.slice(0, 30).map((b) => ({
            id: `bm:${b.problem_id}`,
            group: 'Bookmark',
            title: `${b.problem_id} · ${b.name}`,
            subtitle: `${b.category}${b.rating ? ` · ${b.rating}` : ''}`,
            onSelect: () => go(`/workspace/${b.problem_id}`, b.problem_id),
          })),
        );
      })
      .catch(() => {});

    listNoteSummaries(controller.signal)
      .then((res) => {
        setNoteHits(
          res.items.slice(0, 30).map((n) => ({
            id: `note:${n.problem_id}`,
            group: 'Note',
            title: `Personal Note: ${n.problem_id}`,
            subtitle: n.time_complexity ? `Complexity: ${n.time_complexity}` : 'Markdown & approach note',
            onSelect: () => go(`/workspace/${n.problem_id}?tab=notes`, n.problem_id),
          })),
        );
      })
      .catch(() => {});

    if (lookupHandle) {
      getUserSubmissions(lookupHandle, { limit: 20 }, controller.signal)
        .then((res) => {
          setSubmissionHits(
            res.items.map((s) => ({
              id: `sub:${s.submission_id}`,
              group: 'Submission',
              title: `${s.problem_id} · #${s.submission_id} (${s.verdict ?? 'IN QUEUE'})`,
              subtitle: `${s.problem_name} · ${s.programming_language}`,
              onSelect: () =>
                go(`/workspace/${s.problem_id}?submission=${s.submission_id}`, s.problem_id),
            })),
          );
        })
        .catch(() => {});
    } else {
      setSubmissionHits([]);
    }

    return () => controller.abort();
  }, [open, activeHandle, authenticated, session?.account?.handle, go]);

  // Debounced live backend search for problems by ID/name
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getProblems(
        {
          search: trimmed || undefined,
          limit: 8,
          sort: trimmed ? 'solved_desc' : 'solved_desc',
          handle: activeHandle || null,
        },
        controller.signal,
      )
        .then((res) => {
          setProblemHits(
            res.items.map((p) => ({
              id: `prob:${p.problem_id}`,
              group: 'Problem',
              title: `${p.problem_id} · ${p.name}`,
              subtitle: `${p.rating ?? 'Unrated'} · ${p.tags.slice(0, 3).join(', ') || 'No tags'}`,
              onSelect: () => go(`/workspace/${p.problem_id}`, p.problem_id),
            })),
          );
        })
        .catch(() => {});
    }, trimmed ? 120 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, activeHandle, go]);

  const staticItems = useMemo<CommandPaletteItem[]>(
    () => [
      {
        id: 'page:problems',
        group: 'Page',
        title: 'Problems & Home',
        subtitle: 'Browse Codeforces problem bank & filters',
        shortcut: 'G P',
        onSelect: () => go('/'),
      },
      {
        id: 'page:dashboard',
        group: 'Page',
        title: 'Performance Dashboard & Gamification',
        subtitle: 'Rating graph, XP milestones, heatmap & goals',
        shortcut: 'G D',
        onSelect: () => go('/dashboard'),
      },
      {
        id: 'page:skills',
        group: 'Page',
        title: 'Interactive DSA Skill Tree',
        subtitle: 'Explore 14 connected competitive programming topics',
        shortcut: 'G T',
        onSelect: () => go('/skills'),
      },
      {
        id: 'page:study-plans',
        group: 'Page',
        title: 'Study Plans & Custom Sheets',
        subtitle: '16 curated tracks & personal practice lists',
        onSelect: () => go('/study-plans'),
      },
      {
        id: 'page:bookmarks',
        group: 'Page',
        title: 'Bookmarked Problems',
        subtitle: 'Saved problems with categories & labels',
        onSelect: () => go('/bookmarks'),
      },
      {
        id: 'page:revision',
        group: 'Page',
        title: 'Revision Queue & Calendar',
        subtitle: 'Spaced repetition review schedule',
        onSelect: () => go('/revision'),
      },
      {
        id: 'action:focus',
        group: 'Action',
        title: 'Open Coding Workspace in Focus Mode',
        subtitle: 'Distraction-free editor with practice timer & font controls',
        shortcut: '⌘⇧F',
        onSelect: () => go('/workspace/1850E?focus=1'),
      },
      {
        id: 'action:theme',
        group: 'Action',
        title: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Obsidian Dark Mode',
        subtitle: 'Toggle application color theme',
        onSelect: () => {
          onToggleTheme();
          onClose();
        },
      },
    ],
    [go, onClose, onToggleTheme, theme],
  );

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matches = (item: CommandPaletteItem) =>
      !q ||
      item.title.toLowerCase().includes(q) ||
      (item.subtitle ?? '').toLowerCase().includes(q) ||
      item.group.toLowerCase().includes(q);

    if (!q) {
      return [
        ...staticItems.slice(0, 6),
        ...staticItems.slice(6),
        ...problemHits.slice(0, 5),
        ...bookmarkHits.slice(0, 3),
        ...submissionHits.slice(0, 3),
      ];
    }

    return [
      ...problemHits,
      ...staticItems.filter(matches),
      ...studyPlanHits.filter(matches).slice(0, 5),
      ...bookmarkHits.filter(matches).slice(0, 5),
      ...noteHits.filter(matches).slice(0, 5),
      ...submissionHits.filter(matches).slice(0, 5),
    ];
  }, [query, staticItems, problemHits, studyPlanHits, bookmarkHits, noteHits, submissionHits]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query, visibleItems.length]);

  if (!open) return null;

  const renderIcon = (group: CommandPaletteItem['group']) => {
    switch (group) {
      case 'Problem':
        return <Terminal size={13} style={{ color: 'var(--fc-accent)' }} />;
      case 'Study Plan':
        return <BookOpen size={13} style={{ color: '#61b9d1' }} />;
      case 'Bookmark':
        return <Bookmark size={13} style={{ color: 'var(--fc-accent-light)' }} />;
      case 'Note':
        return <FileText size={13} style={{ color: '#a78bfa' }} />;
      case 'Submission':
        return <History size={13} style={{ color: 'var(--fc-success)' }} />;
      case 'Action':
        return <Sparkles size={13} style={{ color: 'var(--fc-accent)' }} />;
      default:
        return <Compass size={13} style={{ color: 'var(--fc-text-secondary)' }} />;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-[16px] border shadow-2xl"
        style={{
          backgroundColor: 'var(--fc-bg-panel)',
          borderColor: 'var(--fc-border-strong)',
          boxShadow: '0 24px 80px rgba(0, 0, 0, 0.65)',
        }}
      >
        <div
          className="flex items-center gap-2.5 border-b px-4 py-3"
          style={{ borderColor: 'var(--fc-border)' }}
        >
          <Search size={15} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                onClose();
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => Math.min(visibleItems.length - 1, i + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) => Math.max(0, i - 1));
              } else if (e.key === 'Enter' && visibleItems[selectedIdx]) {
                e.preventDefault();
                visibleItems[selectedIdx].onSelect();
              }
            }}
            placeholder="Search problems, pages, study plans, bookmarks, notes, submissions..."
            aria-label="Command palette search"
            className="w-full bg-transparent text-[13px] outline-none placeholder:text-[var(--fc-text-muted)]"
            style={{ color: 'var(--fc-text-primary)' }}
          />
          <kbd
            className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
            style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-muted)' }}
          >
            ESC
          </kbd>
        </div>

        {!query.trim() && recentQueries.length > 0 && (
          <div
            className="flex flex-wrap items-center gap-1.5 border-b px-4 py-2 text-[11px]"
            style={{ borderColor: 'var(--fc-border)', backgroundColor: 'rgba(255,255,255,0.015)' }}
          >
            <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
              Recent:
            </span>
            {recentQueries.map((rq) => (
              <button
                key={rq}
                type="button"
                onClick={() => setQuery(rq)}
                className="rounded border px-2 py-0.5 font-mono text-[10.5px] transition hover:border-[var(--fc-border-amber)]"
                style={{
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-secondary)',
                }}
              >
                {rq}
              </button>
            ))}
          </div>
        )}

        <div role="listbox" aria-label="Command results" className="max-h-[380px] overflow-y-auto p-2">
          {visibleItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-[12px]" style={{ color: 'var(--fc-text-muted)' }}>
              No matching problems, notes, bookmarks, or actions found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            visibleItems.map((item, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={item.onSelect}
                  className="flex w-full items-center justify-between gap-3 rounded-[9px] px-3 py-2 text-left transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0">{renderIcon(item.group)}</span>
                    <div className="min-w-0">
                      <div
                        className="truncate text-[12.5px] font-medium"
                        style={{ color: 'var(--fc-text-primary)' }}
                      >
                        {item.title}
                      </div>
                      {item.subtitle && (
                        <div className="truncate font-mono text-[10.5px]" style={{ color: 'var(--fc-text-muted)' }}>
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span
                      className="rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase"
                      style={{
                        borderColor: 'var(--fc-border)',
                        color: 'var(--fc-text-muted)',
                      }}
                    >
                      {item.group}
                    </span>
                    {item.shortcut && (
                      <kbd
                        className="hidden rounded border px-1.5 py-0.5 font-mono text-[9.5px] sm:inline"
                        style={{
                          borderColor: 'var(--fc-border)',
                          color: 'var(--fc-text-secondary)',
                        }}
                      >
                        {item.shortcut}
                      </kbd>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2 font-mono text-[10px]"
          style={{
            borderColor: 'var(--fc-border)',
            backgroundColor: 'rgba(255,255,255,0.015)',
            color: 'var(--fc-text-muted)',
          }}
        >
          <span className="inline-flex items-center gap-1.5">
            <Keyboard size={11} /> ↑↓ navigate · ↵ open · Esc close
          </span>
          <span className="inline-flex items-center gap-1">
            {theme === 'dark' ? <Moon size={10} /> : <Sun size={10} />}
            <GitBranch size={10} /> ForceCode Command Palette
          </span>
        </div>
      </div>
    </div>
  );
}
