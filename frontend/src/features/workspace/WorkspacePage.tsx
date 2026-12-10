import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Play,
  Send,
  Terminal,
} from 'lucide-react';
import { SAMPLE_PROBLEMS, SAMPLE_SUBMISSIONS } from '../../data/mockData';
import { RatingBadge } from '../../components/RatingBadge';

const STARTER_CODE: Record<string, string> = {
  'cpp20': `#include <bits/stdc++.h>
using namespace std;

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    // Phase 1 editor preview (CodeMirror 6 arrives in Phase 5)
    return 0;
}
`,
  'python3': `import sys

def solve() -> None:
    data = sys.stdin.read().split()
    # Phase 1 editor preview (CodeMirror 6 arrives in Phase 5)
    pass

if __name__ == "__main__":
    solve()
`,
  'java21': `import java.io.*;
import java.util.*;

public class Main {
    public static void main(String[] args) throws Exception {
        // Phase 1 editor preview (CodeMirror 6 arrives in Phase 5)
    }
}
`,
};

export function WorkspacePage() {
  const { problemId } = useParams<{ problemId: string }>();
  const problem =
    SAMPLE_PROBLEMS.find((p) => p.id.toLowerCase() === problemId?.toLowerCase()) ??
    SAMPLE_PROBLEMS[2]; // default 1850E

  const [leftTab, setLeftTab] = useState<'description' | 'submissions' | 'notes'>('description');
  const [mobilePane, setMobilePane] = useState<'problem' | 'editor'>('problem');
  const [splitPercent, setSplitPercent] = useState(48);
  const [language, setLanguage] = useState<'cpp20' | 'python3' | 'java21'>('cpp20');
  const [code, setCode] = useState(() => STARTER_CODE.cpp20);
  const [notes, setNotes] = useState(
    'Phase 1 local notes preview. Per-problem SQLite persistence arrives in Phase 6.',
  );
  const [customInput, setCustomInput] = useState(problem.samples[0]?.input ?? '');
  const [testTab, setTestTab] = useState<'sample' | 'custom'>('sample');
  const [showTags, setShowTags] = useState(false);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(`fc_draft_${problem.id}_${language}`);
    setCode(saved ?? STARTER_CODE[language]);
  }, [problem.id, language]);

  useEffect(() => {
    setCustomInput(problem.samples[0]?.input ?? '');
  }, [problem]);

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

  const handleCopySample = async (text: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1200);
    } catch {
      // Clipboard unavailable in headless test/sandbox
    }
  };

  const cfUrl = `https://codeforces.com/problemset/problem/${problem.contestId}/${problem.index}`;
  const lineCount = code.split('\n').length;

  return (
    <div className="flex h-[calc(100vh-49px)] flex-col overflow-hidden">
      {/* Mobile Pane Toggle */}
      <div
        className="flex items-center gap-1 border-b px-3 py-1.5 md:hidden"
        style={{
          backgroundColor: 'var(--fc-bg-surface)',
          borderColor: 'var(--fc-border)',
        }}
      >
        <button
          type="button"
          onClick={() => setMobilePane('problem')}
          className="flex-1 rounded py-1 text-[12px] font-medium"
          style={{
            backgroundColor: mobilePane === 'problem' ? 'var(--fc-bg-elevated)' : 'transparent',
            color: mobilePane === 'problem' ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
          }}
        >
          Problem
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('editor')}
          className="flex-1 rounded py-1 text-[12px] font-medium"
          style={{
            backgroundColor: mobilePane === 'editor' ? 'var(--fc-bg-elevated)' : 'transparent',
            color: mobilePane === 'editor' ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
          }}
        >
          Code Editor
        </button>
      </div>

      {/* Resizable Split Workspace */}
      <div ref={containerRef} className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT PANE: Integrated LeetCode-Style Problem Viewer */}
        <section
          aria-label="Problem statement pane"
          className={[
            'flex min-h-0 flex-col border-r',
            mobilePane === 'problem' ? 'flex w-full' : 'hidden md:flex',
          ].join(' ')}
          style={{
            width: typeof window !== 'undefined' && window.innerWidth >= 768 ? `${splitPercent}%` : undefined,
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          {/* Left Pane Tabs */}
          <div
            className="flex items-center justify-between border-b px-3 py-1.5"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div className="flex items-center gap-1">
              {(['description', 'submissions', 'notes'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setLeftTab(tab)}
                  className="rounded px-2.5 py-1 text-[12px] font-medium capitalize transition-colors"
                  style={{
                    backgroundColor: leftTab === tab ? 'var(--fc-bg-surface)' : 'transparent',
                    color: leftTab === tab ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                  }}
                >
                  {tab}
                </button>
              ))}
            </div>

            <a
              href={cfUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium hover:underline"
              style={{ color: 'var(--fc-text-secondary)' }}
            >
              <span>Codeforces</span>
              <ExternalLink size={11} />
            </a>
          </div>

          {/* Left Pane Scroll Body */}
          <div className="flex-1 overflow-y-auto p-4">
            {leftTab === 'description' && (
              <div className="flex flex-col gap-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px]" style={{ color: 'var(--fc-accent)' }}>
                        {problem.id}
                      </span>
                      <h1 className="text-[17px] font-bold">{problem.name}</h1>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      <RatingBadge rating={problem.rating} />
                      <span>Time: {problem.timeLimit}</span>
                      <span>·</span>
                      <span>Memory: {problem.memoryLimit}</span>
                    </div>
                  </div>
                  <span
                    className="rounded border px-2 py-0.5 font-mono text-[10px] uppercase"
                    style={{
                      backgroundColor: 'var(--fc-accent-soft)',
                      borderColor: 'var(--fc-accent-border)',
                      color: 'var(--fc-accent)',
                    }}
                  >
                    Sample Layout · Phase 1
                  </span>
                </div>

                <p className="text-[13px] leading-relaxed">{problem.statementPreview}</p>

                <div>
                  <h2 className="mb-1 text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
                    Input
                  </h2>
                  <p className="text-[13px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    {problem.inputSpec}
                  </p>
                </div>

                <div>
                  <h2 className="mb-1 text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
                    Output
                  </h2>
                  <p className="text-[13px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    {problem.outputSpec}
                  </p>
                </div>

                {/* Sample Test Cases */}
                <div className="flex flex-col gap-2">
                  <h2 className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
                    Sample Test Cases
                  </h2>
                  {problem.samples.map((s, idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-md border"
                      style={{
                        borderColor: 'var(--fc-border)',
                        backgroundColor: 'var(--fc-bg-canvas)',
                      }}
                    >
                      <div
                        className="flex items-center justify-between border-b px-3 py-1 text-[11px]"
                        style={{
                          borderColor: 'var(--fc-border)',
                          backgroundColor: 'var(--fc-bg-elevated)',
                        }}
                      >
                        <span className="font-mono font-medium">Example {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleCopySample(s.input, idx)}
                          className="inline-flex items-center gap-1 text-[11px]"
                          style={{ color: 'var(--fc-text-secondary)' }}
                        >
                          {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedIdx === idx ? 'Copied' : 'Copy Input'}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 divide-y sm:grid-cols-2 sm:divide-x sm:divide-y-0" style={{ borderColor: 'var(--fc-border)' }}>
                        <div className="p-2.5">
                          <p className="mb-1 font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                            Input
                          </p>
                          <pre className="whitespace-pre-wrap font-mono text-[12px]">{s.input}</pre>
                        </div>
                        <div className="p-2.5" style={{ borderColor: 'var(--fc-border)' }}>
                          <p className="mb-1 font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                            Output
                          </p>
                          <pre className="whitespace-pre-wrap font-mono text-[12px]">{s.output}</pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Collapsible Spoiler-Safe Tags */}
                <div className="border-t pt-3" style={{ borderColor: 'var(--fc-border)' }}>
                  <button
                    type="button"
                    onClick={() => setShowTags((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[12px] font-medium"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    {showTags ? <EyeOff size={13} /> : <Eye size={13} />}
                    <span>{showTags ? 'Hide Problem Tags' : 'Show Problem Tags'}</span>
                  </button>
                  {showTags && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {problem.tags.map((t) => (
                        <span
                          key={t}
                          className="rounded px-2 py-0.5 text-[11px]"
                          style={{
                            backgroundColor: 'var(--fc-bg-elevated)',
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
              <div className="flex flex-col gap-2">
                <p className="text-[12px]" style={{ color: 'var(--fc-text-muted)' }}>
                  Sample submission history preview (live `user.status` history arrives in Phase 5).
                </p>
                {SAMPLE_SUBMISSIONS.map((sub) => (
                  <div
                    key={sub.id}
                    className="flex items-center justify-between rounded border px-3 py-2 text-[12px]"
                    style={{
                      backgroundColor: 'var(--fc-bg-canvas)',
                      borderColor: 'var(--fc-border)',
                    }}
                  >
                    <div>
                      <span
                        className="font-mono font-semibold"
                        style={{ color: sub.verdict === 'OK' ? 'var(--fc-success)' : 'var(--fc-danger)' }}
                      >
                        {sub.verdict}
                      </span>
                      <p className="text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                        {sub.language} · {sub.timestamp}
                      </p>
                    </div>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      {sub.timeMs} ms
                    </span>
                  </div>
                ))}
              </div>
            )}

            {leftTab === 'notes' && (
              <div className="flex flex-col gap-2">
                <label htmlFor="problem-notes" className="text-[12px] font-semibold">
                  Personal Notes ({problem.id})
                </label>
                <textarea
                  id="problem-notes"
                  rows={10}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded border p-3 font-mono text-[12px] outline-none"
                  style={{
                    backgroundColor: 'var(--fc-bg-canvas)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                />
              </div>
            )}
          </div>
        </section>

        {/* RESIZE HANDLE (Desktop) */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize problem and editor panes"
          onMouseDown={() => {
            draggingRef.current = true;
          }}
          className="hidden w-1.5 cursor-col-resize items-center justify-center transition-colors hover:bg-[var(--fc-accent-border)] md:flex"
          style={{ backgroundColor: 'var(--fc-bg-canvas)' }}
        >
          <div className="h-8 w-0.5 rounded-full" style={{ backgroundColor: 'var(--fc-border-strong)' }} />
        </div>

        {/* RIGHT PANE: Code Editor & Runner Preview */}
        <section
          aria-label="Code editor pane"
          className={[
            'flex min-h-0 flex-1 flex-col',
            mobilePane === 'editor' ? 'flex w-full' : 'hidden md:flex',
          ].join(' ')}
          style={{ backgroundColor: 'var(--fc-bg-surface)' }}
        >
          {/* Editor Top Bar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div className="flex items-center gap-2">
              <Terminal size={14} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
              <select
                aria-label="Programming language"
                value={language}
                onChange={(e) => setLanguage(e.target.value as 'cpp20' | 'python3' | 'java21')}
                className="rounded border px-2 py-1 text-[12px] font-medium outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-surface)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              >
                <option value="cpp20">GNU C++20</option>
                <option value="python3">Python 3</option>
                <option value="java21">Java 21</option>
              </select>
              <span className="text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                Auto-saved locally
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled
                title="Remote code execution is implemented in Phase 7 (never simulated)"
                className="inline-flex cursor-not-allowed items-center gap-1 rounded border px-2.5 py-1 text-[12px] font-medium opacity-70"
                style={{
                  backgroundColor: 'var(--fc-bg-surface)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-secondary)',
                }}
              >
                <Play size={12} />
                <span>Run (Phase 7)</span>
              </button>
              <button
                type="button"
                disabled
                title="Official Codeforces submission integration arrives in Phase 9 (never simulated)"
                className="inline-flex cursor-not-allowed items-center gap-1 rounded px-2.5 py-1 text-[12px] font-semibold opacity-70"
                style={{
                  backgroundColor: 'var(--fc-accent)',
                  color: 'var(--fc-accent-fg)',
                }}
              >
                <Send size={12} />
                <span>Submit (Phase 9)</span>
              </button>
            </div>
          </div>

          {/* Monospace Editor with Line Gutter (CodeMirror 6 arrives in Phase 5) */}
          <div className="flex min-h-0 flex-1 overflow-hidden" style={{ backgroundColor: 'var(--fc-bg-canvas)' }}>
            <div
              aria-hidden="true"
              className="select-none border-r px-2.5 py-3 text-right font-mono text-[12px] leading-[1.6]"
              style={{
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-muted)',
                backgroundColor: 'var(--fc-bg-surface)',
              }}
            >
              {Array.from({ length: Math.max(lineCount, 12) }, (_, i) => (
                <div key={i}>{i + 1}</div>
              ))}
            </div>
            <textarea
              aria-label="Code editor"
              spellCheck={false}
              value={code}
              onChange={(e) => handleCodeChange(e.target.value)}
              className="h-full w-full resize-none bg-transparent p-3 font-mono text-[12px] leading-[1.6] outline-none"
              style={{ color: 'var(--fc-text-primary)' }}
            />
          </div>

          {/* Bottom Test Case Drawer */}
          <div
            className="border-t"
            style={{
              backgroundColor: 'var(--fc-bg-surface)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div
              className="flex items-center justify-between border-b px-3 py-1"
              style={{ borderColor: 'var(--fc-border)', backgroundColor: 'var(--fc-bg-elevated)' }}
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setTestTab('sample')}
                  className="rounded px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: testTab === 'sample' ? 'var(--fc-bg-surface)' : 'transparent',
                    color: testTab === 'sample' ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                  }}
                >
                  Sample Input
                </button>
                <button
                  type="button"
                  onClick={() => setTestTab('custom')}
                  className="rounded px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: testTab === 'custom' ? 'var(--fc-bg-surface)' : 'transparent',
                    color: testTab === 'custom' ? 'var(--fc-text-primary)' : 'var(--fc-text-secondary)',
                  }}
                >
                  Custom Input
                </button>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                Execution pending Phase 7
              </span>
            </div>
            <div className="p-2.5">
              {testTab === 'sample' ? (
                <pre
                  className="max-h-24 overflow-y-auto rounded border p-2 font-mono text-[12px]"
                  style={{
                    backgroundColor: 'var(--fc-bg-canvas)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  {problem.samples[0]?.input ?? ''}
                </pre>
              ) : (
                <textarea
                  aria-label="Custom test input"
                  rows={3}
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  className="w-full resize-none rounded border p-2 font-mono text-[12px] outline-none"
                  style={{
                    backgroundColor: 'var(--fc-bg-canvas)',
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-primary)',
                  }}
                />
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
