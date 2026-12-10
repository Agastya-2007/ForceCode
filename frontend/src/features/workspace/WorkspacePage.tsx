import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Lock,
  Play,
  Send,
  Terminal,
} from 'lucide-react';
import { SAMPLE_PROBLEMS } from '../../data/mockData';
import { LanguageId, ThemeMode } from '../../types';
import { getSubmissionsForProblem } from '../../services/submissionStore';
import { RatingBadge } from '../../components/RatingBadge';
import { CodeEditor } from '../../components/CodeEditor';
import { Button } from '../../components/ui/Button';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { Tabs } from '../../components/ui/Tabs';
import { Tooltip } from '../../components/ui/Tooltip';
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

    // CodeMirror 6 editor with Obsidian Ember theme
    return 0;
}
`,
  python3: `import sys

def solve() -> None:
    data = sys.stdin.read().split()
    # CodeMirror 6 editor with Obsidian Ember theme
    pass

if __name__ == "__main__":
    solve()
`,
  java21: `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws Exception {
        // CodeMirror 6 editor with Obsidian Ember theme
    }
}
`,
};

interface WorkspacePageProps {
  theme: ThemeMode;
}

export function WorkspacePage({ theme }: WorkspacePageProps) {
  const { problemId } = useParams<{ problemId: string }>();
  const problem =
    SAMPLE_PROBLEMS.find((p) => p.id.toLowerCase() === problemId?.toLowerCase()) ??
    SAMPLE_PROBLEMS[2];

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
        ? window.localStorage.getItem(`fc_draft_${problem.id}_cpp20`)
        : null) ?? STARTER_CODE.cpp20,
  );
  const [notes, setNotes] = useState(
    'Phase 1.5 local notes preview. Per-problem SQLite persistence arrives in Phase 6.',
  );
  const [customInput, setCustomInput] = useState(problem.samples[0]?.input ?? '');
  const [testTab, setTestTab] = useState<'sample' | 'custom' | 'expected'>('sample');
  const [showTags, setShowTags] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<number | null>(null);
  const [restoreNotice, setRestoreNotice] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const submissions = useMemo(() => getSubmissionsForProblem(problem.id), [problem.id]);
  const selectedSubmission = useMemo(
    () => submissions.find((s) => s.id === selectedSubmissionId) ?? null,
    [submissions, selectedSubmissionId],
  );

  useEffect(() => {
    const saved = window.localStorage.getItem(`fc_draft_${problem.id}_${language}`);
    setCode(saved ?? STARTER_CODE[language]);
  }, [problem.id, language]);

  useEffect(() => {
    setCustomInput(problem.samples[0]?.input ?? '');
    setSelectedSubmissionId(null);
  }, [problem]);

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

  const handleCodeChange = (next: string) => {
    setCode(next);
    window.localStorage.setItem(`fc_draft_${problem.id}_${language}`, next);
  };

  const handleRestoreSnapshot = (restoredCode: string, targetLang: LanguageId) => {
    window.localStorage.setItem(`fc_draft_${problem.id}_${targetLang}`, restoredCode);
    setLanguage(targetLang);
    setCode(restoredCode);
    setMobilePane('editor');
    setRestoreNotice(`Restored snapshot to ${targetLang.toUpperCase()} editor`);
    setTimeout(() => setRestoreNotice(null), 2400);
  };

  const handleCopySample = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1200);
    } catch {
      // Clipboard unavailable in headless environments
    }
  };

  const cfUrl = `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
  const indentSize: 2 | 4 = indentPref === '2' ? 2 : 4;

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
        {/* LEFT PANE: Problem Statement, Submissions & Notes */}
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
          {/* Left Panel Tabs */}
          <div
            className="flex items-center justify-between border-b px-3.5 py-2"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              borderColor: 'var(--fc-border)',
            }}
          >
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

          {/* Left Scroll Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {leftTab === 'description' && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-[12px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                        {problem.id}
                      </span>
                      <h1 className="font-display text-[20px] font-bold tracking-tight">
                        {problem.name}
                      </h1>
                    </div>
                    <div
                      className="mt-2 flex flex-wrap items-center gap-2 font-mono text-[11px]"
                      style={{ color: 'var(--fc-text-secondary)' }}
                    >
                      <RatingBadge rating={problem.rating} />
                      <span>Time: {problem.timeLimit}</span>
                      <span>·</span>
                      <span>Memory: {problem.memoryLimit}</span>
                    </div>
                  </div>
                  <span
                    className="rounded-[4px] border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--fc-accent-soft)',
                      borderColor: 'var(--fc-accent-border)',
                      color: 'var(--fc-accent-light)',
                    }}
                  >
                    Sample Layout · Phase 1.5
                  </span>
                </div>

                <p className="text-[13px] leading-[1.7]">{problem.statementPreview}</p>

                <div
                  className="rounded-[9px] border p-3.5"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  <h2
                    className="mb-1 font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                    style={{ color: 'var(--fc-text-muted)' }}
                  >
                    Input Specification
                  </h2>
                  <p className="text-[13px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                    {problem.inputSpec}
                  </p>
                </div>

                <div
                  className="rounded-[9px] border p-3.5"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  <h2
                    className="mb-1 font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                    style={{ color: 'var(--fc-text-muted)' }}
                  >
                    Output Specification
                  </h2>
                  <p className="text-[13px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                    {problem.outputSpec}
                  </p>
                </div>

                {/* Sample Test Cases */}
                <div className="flex flex-col gap-2.5">
                  <h2
                    className="font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                    style={{ color: 'var(--fc-text-muted)' }}
                  >
                    Sample Test Cases
                  </h2>
                  {problem.samples.map((s, idx) => (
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
                            onClick={() => {
                              setCustomInput(s.input);
                              setTestTab('custom');
                            }}
                            className="fc-focus cursor-pointer font-mono text-[10px] hover:text-[var(--fc-accent)]"
                            style={{ color: 'var(--fc-text-secondary)' }}
                          >
                            Use in Custom
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopySample(s.input, idx)}
                            className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                            style={{ color: 'var(--fc-text-secondary)' }}
                          >
                            {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedIdx === idx ? 'Copied' : 'Copy Input'}</span>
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
                          <pre className="whitespace-pre-wrap font-mono text-[12px]">{s.input}</pre>
                        </div>
                        <div className="p-3" style={{ borderColor: 'var(--fc-border)' }}>
                          <p className="mb-1 font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                            Output
                          </p>
                          <pre className="whitespace-pre-wrap font-mono text-[12px]">{s.output}</pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Spoiler-Safe Tags Toggle */}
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
                      {problem.tags.map((t) => (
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
                      ))}
                    </div>
                  )}
                </div>
              </div>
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
                <div className="flex flex-col gap-2.5">
                  <div
                    className="flex items-center justify-between rounded-[8px] border px-3 py-2 text-[11px]"
                    style={{
                      backgroundColor: 'var(--fc-accent-soft)',
                      borderColor: 'var(--fc-accent-border)',
                      color: 'var(--fc-text-secondary)',
                    }}
                  >
                    <span>
                      <strong style={{ color: 'var(--fc-text-primary)' }}>Demonstration Submissions:</strong>{' '}
                      Click any entry to inspect metadata, immutable snapshots, or Codeforces links.
                    </span>
                  </div>

                  {submissions.map((sub) => {
                    const hasSource = sub.sourceCode !== null;
                    const isProblemMatch = sub.problemId.toLowerCase() === problem.id.toLowerCase();
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => setSelectedSubmissionId(sub.id)}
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
                                color: sub.verdict === 'OK' ? 'var(--fc-success)' : 'var(--fc-danger)',
                              }}
                            >
                              {sub.verdict}
                            </span>
                            <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                              #{sub.id}
                            </span>
                            {!isProblemMatch && (
                              <span
                                className="rounded px-1.5 py-0.5 font-mono text-[9px]"
                                style={{
                                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
                                  color: 'var(--fc-text-secondary)',
                                }}
                              >
                                {sub.problemId}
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
                            {sub.language} · {sub.timeMs} ms ·{' '}
                            {sub.passedTestCount !== undefined ? `${sub.passedTestCount} tests · ` : ''}
                            {sub.timestamp}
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
                  })}
                </div>
              )
            )}

            {leftTab === 'notes' && (
              <div className="flex flex-col gap-2">
                <label htmlFor="problem-notes" className="font-mono text-[11px] font-semibold">
                  PERSONAL NOTES ({problem.id})
                </label>
                <textarea
                  id="problem-notes"
                  rows={12}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                <pre
                  className="max-h-24 overflow-y-auto rounded-[7px] border p-2.5 font-mono text-[12px]"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  {problem.samples[0]?.input ?? ''}
                </pre>
              )}
              {testTab === 'custom' && (
                <textarea
                  aria-label="Custom test input"
                  rows={3}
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
                <pre
                  className="max-h-24 overflow-y-auto rounded-[7px] border p-2.5 font-mono text-[12px]"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  {problem.samples[0]?.output ?? ''}
                </pre>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
