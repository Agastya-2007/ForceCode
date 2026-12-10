import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Lock,
  RotateCcw,
} from 'lucide-react';
import { LanguageId, SubmissionPreview, ThemeMode } from '../../types';
import { getCodeforcesSubmissionUrl } from '../../services/submissionStore';
import { CodeEditor } from '../../components/CodeEditor';
import { Button } from '../../components/ui/Button';

interface SubmissionDetailViewProps {
  submission: Readonly<SubmissionPreview>;
  theme: ThemeMode;
  onBack: () => void;
  onRestoreCode: (code: string, languageId: LanguageId) => void;
}

export function SubmissionDetailView({
  submission,
  theme,
  onBack,
  onRestoreCode,
}: SubmissionDetailViewProps) {
  const [copied, setCopied] = useState(false);
  const [restored, setRestored] = useState(false);

  const cfSubmissionUrl = getCodeforcesSubmissionUrl(
    submission.contestId,
    submission.id,
  );
  const isAccepted = submission.verdict === 'OK';
  const memoryFormatted =
    submission.memoryKb >= 1024
      ? `${(submission.memoryKb / 1024).toFixed(2)} MB`
      : `${submission.memoryKb} KB`;

  const passedTestsLabel =
    submission.passedTestCount !== undefined
      ? submission.totalTestCount !== undefined
        ? `${submission.passedTestCount} / ${submission.totalTestCount} passed`
        : `${submission.passedTestCount} passed`
      : 'Not reported';

  const handleCopy = async () => {
    if (!submission.sourceCode) return;
    try {
      await navigator.clipboard.writeText(submission.sourceCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard unavailable in headless environments
    }
  };

  const handleRestore = () => {
    if (!submission.sourceCode) return;
    onRestoreCode(submission.sourceCode, submission.languageId);
    setRestored(true);
    setTimeout(() => setRestored(false), 1800);
  };

  return (
    <div className="flex flex-col gap-3.5" data-testid="submission-detail-view">
      {/* Top Navigation & External CF Link */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="fc-focus inline-flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-[12px] font-medium transition-colors hover:text-[var(--fc-accent)]"
          style={{ color: 'var(--fc-text-secondary)' }}
        >
          <ArrowLeft size={13} />
          <span>Back to Submissions</span>
        </button>

        <a
          href={cfSubmissionUrl}
          target="_blank"
          rel="noreferrer"
          className="fc-focus inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10px] transition-colors hover:border-[var(--fc-border-amber)] hover:text-[var(--fc-accent)]"
          style={{
            borderColor: 'var(--fc-border)',
            color: 'var(--fc-text-secondary)',
          }}
        >
          <span>CF #{submission.id}</span>
          <ExternalLink size={11} />
        </a>
      </div>

      {/* Verdict & Metadata Summary Card */}
      <div
        className="rounded-[10px] border p-3.5"
        style={{
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          borderColor: 'var(--fc-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="font-mono text-[13px] font-bold"
              style={{ color: isAccepted ? 'var(--fc-success)' : 'var(--fc-danger)' }}
            >
              {submission.verdict}
            </span>
            <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              #{submission.id}
            </span>
          </div>

          {submission.isDemoData && (
            <span
              className="rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
              style={{
                backgroundColor: 'var(--fc-accent-soft)',
                borderColor: 'var(--fc-accent-border)',
                color: 'var(--fc-accent-light)',
              }}
            >
              Demo Submission
            </span>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px] sm:grid-cols-3">
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Problem
            </p>
            <p className="mt-0.5 font-medium" style={{ color: 'var(--fc-text-primary)' }}>
              <span className="font-mono">{submission.problemId}</span> · {submission.problemName}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Language
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-primary)' }}>
              {submission.language}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Submitted At
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-secondary)' }}>
              {submission.submittedAt}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Execution Time
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-primary)' }}>
              {submission.timeMs} ms
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Memory
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-primary)' }}>
              {memoryFormatted}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Passed Tests
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-primary)' }}>
              {passedTestsLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Immutable Source Code Viewer or Unavailable Notice */}
      {submission.sourceCode !== null ? (
        <div
          className="overflow-hidden rounded-[10px] border"
          style={{
            borderColor: 'var(--fc-border-strong)',
            backgroundColor: 'var(--fc-bg-editor)',
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2"
            style={{
              borderColor: 'var(--fc-border)',
              backgroundColor: 'rgba(255, 255, 255, 0.025)',
            }}
          >
            <span className="inline-flex items-center gap-1.5 font-mono text-[10px]" style={{ color: 'var(--fc-text-secondary)' }}>
              <Lock size={11} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
              Immutable ForceCode Snapshot
            </span>

            <div className="flex items-center gap-2">
              <Button variant="secondary" size="sm" onClick={handleCopy}>
                {copied ? <Check size={12} /> : <Copy size={12} />}
                <span>{copied ? 'Copied' : 'Copy Code'}</span>
              </Button>
              <Button variant="primary" size="sm" onClick={handleRestore}>
                <RotateCcw size={12} />
                <span>{restored ? 'Restored!' : 'Restore to Editor'}</span>
              </Button>
            </div>
          </div>

          <div className="max-h-[340px] overflow-auto">
            <CodeEditor
              value={submission.sourceCode}
              language={submission.languageId}
              theme={theme}
              readOnly
              ariaLabel={`Source code for submission ${submission.id}`}
            />
          </div>
        </div>
      ) : (
        <div
          className="flex flex-col items-start gap-2.5 rounded-[10px] border p-4"
          style={{
            backgroundColor: 'rgba(255, 255, 255, 0.02)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div className="flex items-center gap-2">
            <Lock size={14} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
            <h3 className="font-display text-[13px] font-semibold">
              Source Code Unavailable via Official API
            </h3>
          </div>
          <p className="text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
            Historical Codeforces submissions synced via the official API (`user.status`) do not
            include source code. ForceCode never fabricates historical source code. Open the
            submission directly on Codeforces while logged in to inspect it.
          </p>
          <a
            href={cfSubmissionUrl}
            target="_blank"
            rel="noreferrer"
            className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-colors hover:border-[var(--fc-border-amber)]"
            style={{
              backgroundColor: 'var(--fc-accent-soft)',
              borderColor: 'var(--fc-accent-border)',
              color: 'var(--fc-accent-light)',
            }}
          >
            <span>Open Submission on Codeforces</span>
            <ExternalLink size={12} />
          </a>
        </div>
      )}
    </div>
  );
}
