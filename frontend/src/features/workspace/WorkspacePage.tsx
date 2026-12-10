import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileWarning,
  Lock,
  Play,
  RefreshCw,
  Send,
  Terminal,
} from 'lucide-react';
import { getProblemById, getUserSubmissions } from '../../api/client';
import { ApiProblemDetail, ApiSubmissionItem, LanguageId, ThemeMode } from '../../types';
import { getLocalSnapshotsForProblem } from '../../services/submissionStore';
import { useBookmarks } from '../../hooks/useBookmarks';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { CodeEditor } from '../../components/CodeEditor';
import { Button } from '../../components/ui/Button';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { Tabs } from '../../components/ui/Tabs';
import { Tooltip } from '../../components/ui/Tooltip';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { SubmissionDetailView } from './SubmissionDetailView';

const LANGUAGE_OPTIONS: DropdownOption<LanguageId>[] = [
  { value: 'cpp20', label: 'GNU C++20' },
  { value: 'python3', label: 'Python 3' },
  { value: 'java21', label: 'Java 21' },
];

type IndentOption = '4' | '2';

const INDENT_OPTIONS: DropdownOption<IndentOption>[] = [
  { value: '4', label: '4 spaces' },
  { value: '2', label: '2 spaces' },
];

const STARTER_CODE: Record<LanguageId, string> = {
  cpp20: `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    return 0;
}
`,
  python3: `import sys

def solve() -> None:
    data = sys.stdin.read().split()
    pass

if __name__ == "__main__":
    solve()
`,
  java21: `import java.io.*;
import java.util.*;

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

interface WorkspacePageProps {
  theme: ThemeMode;
}

export function WorkspacePage({ theme }: WorkspacePageProps) {
  const { problemId: rawParam } = useParams<{ problemId: string }>();
  const targetProblemId = rawParam?.trim() || '1850E';

  const { isBookmarked, toggleBookmark } = useBookmarks();
  const { activeHandle } = useActiveHandle();

  const [problem, setProblem] = useState<ApiProblemDetail | null>(null);
  const [problemLoading, setProblemLoading] = useState(true);
  const [problemError, setProblemError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  const [submissionsScope, setSubmissionsScope] = useState<'problem' | 'all'>('problem');
  const [remoteSubmissions, setRemoteSubmissions] = useState<ApiSubmissionItem[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionsError, setSubmissionsError] = useState<string | null>(null);

  const [leftTab, setLeftTab] = useState<'description' | 'submissions' | 'notes'>('description');
  const [mobilePane, setMobilePane] = useState<'problem' | 'editor'>('problem');
  const [splitPercent, setSplitPercent] = useState(48);
  const [language, setLanguage] = useState<LanguageId>('cpp20');
  const [indentPref, setIndentPref] = useState<IndentOption>(() => {
    const saved =
      typeof window !== 'undefined' ? window.localStorage.getItem('forcecode_indent_size') : null;
    return saved === '2' ? '2' : '4';
  });
  const [code, setCode] = useState(
    () =>
      (typeof window !== 'undefined'
        ? window.localStorage.getItem(`fc_draft_${targetProblemId}_cpp20`)
        : null) ?? STARTER_CODE.cpp20,
  );
  const [notes, setNotes] = useState('');
  const [customInput, setCustomInput] = useState('');
  const [testTab, setTestTab] = useState<'sample' | 'custom' | 'expected'>('custom');
  const [showTags, setShowTags] = useState(false);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<number | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const savedProblemsQuery =
    typeof window !== 'undefined' ? window.sessionStorage.getItem('fc_problems_query') ?? '' : '';

  const activeId = problem?.problem_id ?? targetProblemId;

  // Fetch real problem metadata (and personal user status/attempts if handle connected)
  useEffect(() => {
    const controller = new AbortController();
    setProblemLoading(true);
    setProblemError(null);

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

    return () => controller.abort();
  }, [targetProblemId, activeHandle, retryTick]);

  // Fetch real user submissions when a handle is connected
  useEffect(() => {
    if (!activeHandle) {
      setRemoteSubmissions([]);
      setSubmissionsError(null);
      return;
    }
    const controller = new AbortController();
    setSubmissionsLoading(true);
    setSubmissionsError(null);

    getUserSubmissions(
      activeHandle,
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
  }, [activeHandle, activeId, submissionsScope]);

  // Load saved code draft & local notes per problemId + language
  useEffect(() => {
    const savedDraft = window.localStorage.getItem(`fc_draft_${targetProblemId}_${language}`);
    setCode(savedDraft ?? STARTER_CODE[language]);
  }, [targetProblemId, language]);

  useEffect(() => {
    const savedNotes = window.localStorage.getItem(`fc_notes_${targetProblemId}`);
    setNotes(
      savedNotes ??
        'Personal notes for this problem (saved locally in browser; SQLite sync arrives in Phase 6).',
    );
    setSelectedSubmissionId(null);
  }, [targetProblemId]);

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

  // Merge immutable ForceCode snapshots with official synced Codeforces records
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
    window.localStorage.setItem(`fc_draft_${targetProblemId}_${language}`, next);
  };

  const handleNotesChange = (next: string) => {
    setNotes(next);
    window.localStorage.setItem(`fc_notes_${targetProblemId}`, next);
  };

  const handleRestoreSnapshot = (restoredCode: string, targetLang: LanguageId) => {
    window.localStorage.setItem(`fc_draft_${targetProblemId}_${targetLang}`, restoredCode);
    setLanguage(targetLang);
    setCode(restoredCode);
    setMobilePane('editor');
    setRestoreNotice(`Restored snapshot to ${targetLang.toUpperCase()} editor`);
    setTimeout(() => setRestoreNotice(null), 2400);
  };

  const indentSize: 2 | 4 = indentPref === '2' ? 2 : 4;
  const bookmarked = isBookmarked(activeId);
  const cfUrl = problem ? buildCodeforcesUrl(problem) : 'https://codeforces.com/problemset';

  return (
    <div className="flex h-[calc(100vh-76px)] flex-col gap-2 px-3 pb-3">
      {/* Mobile Pane Toggle */}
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

      {/* Resizable Split Workspace */}
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANE: Real Problem Metadata, Honest Statement State, Real Submissions & Notes */}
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
                ]}
              />
            </div>

            <div className="flex items-center gap-2">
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
              problemLoading ? (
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
                  {/* Real Problem Header */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                          {problem.problem_id}
                        </span>
                        <h1 className="font-display text-[20px] font-bold tracking-tight">
                          {problem.name}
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
                        <span>Global solved: {problem.solved_count.toLocaleString()}</span>
                        {problem.user_attempts !== null && problem.user_attempts > 0 && (
                          <>
                            <span>·</span>
                            <span style={{ color: 'var(--fc-accent-light)' }}>
                              Your attempts: {problem.user_attempts}
                            </span>
                          </>
                        )}
                        {problem.points !== null && (
                          <>
                            <span>·</span>
                            <span>{problem.points} pts</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Contest Metadata Card */}
                  {problem.contest_name && (
                    <div
                      className="rounded-[9px] border px-3.5 py-2.5"
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.02)',
                        borderColor: 'var(--fc-border)',
                      }}
                    >
                      <p className="font-mono text-[9px] uppercase tracking-[1px]" style={{ color: 'var(--fc-text-muted)' }}>
                        Contest Source
                      </p>
                      <p className="mt-0.5 text-[12px] font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                        {problem.contest_name}{' '}
                        {problem.contest_id !== null && (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                            (#{problem.contest_id} · Index {problem.problem_index})
                          </span>
                        )}
                      </p>
                    </div>
                  )}

                  {/* Honest Unavailable Statement State */}
                  <div
                    className="flex flex-col items-start gap-3 rounded-[10px] border p-4"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.02)',
                      borderColor: 'var(--fc-border-amber)',
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <FileWarning size={15} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
                      <h2 className="font-display text-[14px] font-semibold">
                        Full Problem Statement Not Imported Yet
                      </h2>
                    </div>
                    <p className="text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                      The official Codeforces API (<code>problemset.problems</code>) provides
                      problem metadata, ratings, tags, and global solved counts, but does not expose
                      problem descriptions, time/memory limits, or sample test cases. ForceCode never
                      fabricates statements or scrapes protected HTML pages.
                    </p>
                    <p className="text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-muted)' }}>
                      User-triggered statement &amp; sample test import arrives in{' '}
                      <strong style={{ color: 'var(--fc-text-primary)' }}>Phase 5</strong>. Until
                      then, open the official problem page below and use the{' '}
                      <strong style={{ color: 'var(--fc-text-primary)' }}>Custom Input</strong> tab
                      in the console.
                    </p>
                    <a
                      href={cfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[var(--fc-border-amber)]"
                      style={{
                        backgroundColor: 'var(--fc-accent-soft)',
                        borderColor: 'var(--fc-accent-border)',
                        color: 'var(--fc-accent-light)',
                      }}
                    >
                      <span>Open Official Problem on Codeforces</span>
                      <ExternalLink size={12} />
                    </a>
                  </div>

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
                  onBack={() => setSelectedSubmissionId(null)}
                  onRestoreCode={handleRestoreSnapshot}
                />
              ) : (
                <div className="flex flex-col gap-3">
                  {/* Scope Toggle & Active Handle Header */}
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

                    {activeHandle && (
                      <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                        Handle: {activeHandle}
                      </span>
                    )}
                  </div>

                  {!activeHandle && combinedSubmissions.length === 0 ? (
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
                                {hasSource ? 'Snapshot' : 'CF Only'}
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

            {leftTab === 'notes' && (
              <div className="flex flex-col gap-2">
                <label htmlFor="problem-notes" className="font-mono text-[11px] font-semibold">
                  PERSONAL NOTES ({activeId})
                </label>
                <textarea
                  id="problem-notes"
                  rows={12}
                  value={notes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  className="fc-focus w-full rounded-[9px] border p-3.5 font-mono text-[12px] leading-relaxed outline-none"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                />
              </div>
            )}
          </div>
        </section>

        {/* RESIZE HANDLE */}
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

        {/* RIGHT PANE: Deep Obsidian CodeMirror 6 IDE & Test Console */}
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
                options={LANGUAGE_OPTIONS}
                onChange={setLanguage}
              />
              <Dropdown
                label="Indentation size"
                prefix="Indent:"
                value={indentPref}
                options={INDENT_OPTIONS}
                onChange={setIndentPref}
              />
              <span className="hidden font-mono text-[10px] lg:inline" style={{ color: 'var(--fc-text-muted)' }}>
                Auto-saved · ⌘/ comment
              </span>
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

            <div className="flex items-center gap-2">
              <Tooltip content="Remote code execution arrives in Phase 7 (never simulated)">
                <Button variant="secondary" size="sm" disabled>
                  <Play size={12} />
                  <span>Run (Phase 7)</span>
                </Button>
              </Tooltip>
              <Tooltip content="Official Codeforces submission arrives in Phase 9 (never simulated)">
                <Button variant="primary" size="sm" disabled>
                  <Send size={12} />
                  <span>Submit (Phase 9)</span>
                </Button>
              </Tooltip>
            </div>
          </div>

          {/* CodeMirror 6 Editor Surface */}
          <div className="min-h-0 flex-1 overflow-hidden">
            <CodeEditor
              value={code}
              language={language}
              theme={theme}
              indentSize={indentSize}
              ariaLabel="Code editor"
              onChange={handleCodeChange}
            />
          </div>

          {/* Bottom Test Case Console */}
          <div
            className="border-t"
            style={{
              backgroundColor: 'var(--fc-bg-panel)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-3.5 py-1.5"
              style={{
                borderColor: 'var(--fc-border)',
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
              }}
            >
              <Tabs
                ariaLabel="Test case console tabs"
                activeId={testTab}
                onChange={setTestTab}
                items={[
                  { id: 'sample', label: 'Sample Input' },
                  { id: 'custom', label: 'Custom Input' },
                  { id: 'expected', label: 'Expected Output' },
                ]}
              />
              <span className="hidden font-mono text-[10px] sm:inline" style={{ color: 'var(--fc-text-muted)' }}>
                Execution pending Phase 7
              </span>
            </div>
            <div className="p-3">
              {testTab === 'sample' && (
                <div
                  className="rounded-[7px] border p-2.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-muted)',
                  }}
                >
                  Sample test cases are not provided by the Codeforces REST API. Import arrives in
                  Phase 5; enter test cases in Custom Input.
                </div>
              )}
              {testTab === 'custom' && (
                <textarea
                  aria-label="Custom test input"
                  rows={3}
                  placeholder="Paste sample or custom stdin here..."
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  className="fc-focus w-full resize-none rounded-[7px] border p-2.5 font-mono text-[12px] outline-none"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                />
              )}
              {testTab === 'expected' && (
                <div
                  className="rounded-[7px] border p-2.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-muted)',
                  }}
                >
                  Expected outputs are not returned by the Codeforces API. Execution diff arrives in
                  Phase 7.
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
