import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Info,
  Lock,
  RefreshCw,
  RotateCcw,
  Trash2,
  WrapText,
} from 'lucide-react';
import { ApiSubmissionItem, LanguageId, ThemeMode } from '../../types';
import {
  getCodeforcesSubmissionUrl,
  inferLanguageId,
} from '../../services/submissionStore';
import { CodeEditor } from '../../components/CodeEditor';
import { Button } from '../../components/ui/Button';

interface SubmissionDetailViewProps {
  submission: Readonly<ApiSubmissionItem>;
  theme: ThemeMode;
  onBack: () => void;
  onRestoreCode: (code: string, languageId: LanguageId) => void;
  canImportSource?: boolean;
  extensionReady?: boolean;
  importingSource?: boolean;
  importError?: string | null;
  onImportSource?: (submission: ApiSubmissionItem) => void;
  onDeleteImportedSource?: (submissionId: number) => void;
}

export function SubmissionDetailView({
  submission,
  theme,
  onBack,
  onRestoreCode,
  canImportSource = false,
  extensionReady = false,
  importingSource = false,
  importError = null,
  onImportSource,
  onDeleteImportedSource,
}: SubmissionDetailViewProps) {
  const [copied, setCopied] = useState(false);
  const [restored, setRestored] = useState(false);
  const [confirmLoadOpen, setConfirmLoadOpen] = useState(false);
  const [wordWrap, setWordWrap] = useState(false);

  const cfSubmissionUrl = getCodeforcesSubmissionUrl(
    submission.contest_id,
    submission.submission_id,
  );
  const isAccepted = submission.verdict === 'OK';
  const memoryKb =
    submission.memory_consumed_bytes !== null
      ? Math.round(submission.memory_consumed_bytes / 1024)
      : 0;
  const memoryFormatted =
    memoryKb >= 1024 ? `${(memoryKb / 1024).toFixed(2)} MB` : `${memoryKb} KB`;

  const submittedAt = submission.creation_time_seconds
    ? new Date(submission.creation_time_seconds * 1000).toLocaleString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : 'Unknown';

  const passedTestsLabel =
    submission.passed_test_count !== null
      ? `${submission.passed_test_count} passed`
      : 'Not reported';

  const languageId: LanguageId =
    submission.language_id ?? inferLanguageId(submission.programming_language);

  const handleCopy = async () => {
    if (!submission.source_code) return;
    try {
      await navigator.clipboard.writeText(submission.source_code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // Clipboard unavailable in headless environments
    }
  };

  const handleConfirmRestore = () => {
    if (!submission.source_code) return;
    onRestoreCode(submission.source_code, languageId);
    setConfirmLoadOpen(false);
    setRestored(true);
    setTimeout(() => setRestored(false), 1800);
  };

  const provenanceBadge =
    submission.source_origin === 'codeforces_imported'
      ? 'Imported Official Source'
      : submission.source_origin === 'forcecode_snapshot'
        ? submission.linkage_mode === 'user_confirmed'
          ? 'ForceCode Handoff · Confirmed'
          : 'ForceCode Handoff Snapshot'
        : 'Official CF Record';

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
          <span>CF #{submission.submission_id}</span>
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
              style={{
                color: isAccepted
                  ? 'var(--fc-success)'
                  : submission.verdict === 'TESTING' || !submission.verdict
                    ? 'var(--fc-accent)'
                    : 'var(--fc-danger)',
              }}
            >
              {submission.verdict ?? 'IN QUEUE'}
            </span>
            <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              #{submission.submission_id}
            </span>
          </div>

          <span
            className="rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider"
            style={{
              backgroundColor:
                submission.source_origin === 'codeforces_imported'
                  ? 'rgba(62, 207, 142, 0.12)'
                  : 'var(--fc-accent-soft)',
              borderColor:
                submission.source_origin === 'codeforces_imported'
                  ? 'rgba(62, 207, 142, 0.35)'
                  : 'var(--fc-accent-border)',
              color:
                submission.source_origin === 'codeforces_imported'
                  ? '#6ee7b7'
                  : 'var(--fc-accent-light)',
            }}
          >
            {provenanceBadge}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2.5 text-[11px] sm:grid-cols-3">
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Problem
            </p>
            <p className="mt-0.5 font-medium" style={{ color: 'var(--fc-text-primary)' }}>
              <span className="font-mono">{submission.problem_id}</span> · {submission.problem_name}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Language
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-primary)' }}>
              {submission.programming_language}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Submitted At
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-secondary)' }}>
              {submittedAt}
            </p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Execution Time
            </p>
            <p className="mt-0.5 font-mono" style={{ color: 'var(--fc-text-primary)' }}>
              {submission.time_consumed_millis ?? 0} ms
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

      {importError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-[9px] border px-3 py-2 text-[11.5px]"
          style={{
            backgroundColor: 'rgba(239, 83, 80, 0.08)',
            borderColor: 'rgba(239, 83, 80, 0.35)',
            color: '#ffb4b4',
          }}
        >
          <AlertTriangle size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-danger)' }} />
          <span>{importError}</span>
        </div>
      )}

      {/* Source Code Viewer (Imported Official Source OR ForceCode Handoff Snapshot) */}
      {submission.source_code !== null ? (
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
            <span
              className="inline-flex items-center gap-1.5 font-mono text-[10px]"
              style={{ color: 'var(--fc-text-secondary)' }}
            >
              <Lock size={11} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
              {submission.source_origin === 'codeforces_imported'
                ? 'Imported Official Source Code (Private)'
                : submission.linkage_mode
                  ? 'ForceCode Handoff Snapshot'
                  : 'Immutable ForceCode Snapshot'}
            </span>

            <div className="flex flex-wrap items-center gap-1.5">
              {submission.source_origin === 'forcecode_snapshot' &&
                canImportSource &&
                onImportSource && (
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={importingSource}
                    disabled={!extensionReady || importingSource}
                    onClick={() => onImportSource(submission)}
                  >
                    <Download size={12} />
                    <span>Import Official Source</span>
                  </Button>
                )}

              {submission.source_origin === 'codeforces_imported' &&
                canImportSource &&
                onImportSource && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={importingSource}
                    disabled={!extensionReady || importingSource}
                    onClick={() => onImportSource(submission)}
                    title={
                      extensionReady
                        ? 'Re-fetch formatted source code from Codeforces and replace cached entry'
                        : 'Reload ForceCode Companion (v0.2.1+) to re-import source'
                    }
                  >
                    <RefreshCw size={12} />
                    <span>{importingSource ? 'Re-importing…' : 'Re-import Source'}</span>
                  </Button>
                )}

              <Button
                variant={wordWrap ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() => setWordWrap((w) => !w)}
                aria-pressed={wordWrap}
                title="Toggle line wrapping in code viewer"
              >
                <WrapText size={12} />
                <span>{wordWrap ? 'Wrap: On' : 'Wrap: Off'}</span>
              </Button>

              {submission.source_origin === 'codeforces_imported' &&
                onDeleteImportedSource && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onDeleteImportedSource(submission.submission_id)}
                    aria-label="Delete imported source"
                  >
                    <Trash2 size={12} />
                    <span>Delete Imported</span>
                  </Button>
                )}

              <Button variant="secondary" size="sm" onClick={handleCopy}>
                {copied ? <Check size={12} /> : <Copy size={12} />}
                <span>{copied ? 'Copied' : 'Copy Code'}</span>
              </Button>

              {submission.source_origin === 'codeforces_imported' ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setConfirmLoadOpen(true)}
                >
                  <RotateCcw size={12} />
                  <span>{restored ? 'Loaded!' : 'Load into Editor'}</span>
                </Button>
              ) : (
                <Button variant="primary" size="sm" onClick={handleConfirmRestore}>
                  <RotateCcw size={12} />
                  <span>{restored ? 'Restored!' : 'Restore to Editor'}</span>
                </Button>
              )}
            </div>
          </div>

          {submission.source_origin === 'codeforces_imported' &&
            !submission.source_code.includes('\n') &&
            submission.source_code.length > 60 && (
              <div
                className="flex items-start gap-2 border-b px-3 py-2 text-[11px]"
                style={{
                  borderColor: 'var(--fc-border)',
                  backgroundColor: 'rgba(255, 154, 54, 0.08)',
                  color: 'var(--fc-text-secondary)',
                }}
              >
                <AlertTriangle size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-accent)' }} />
                <span>
                  This submission appears compressed onto one line from an earlier import. Click{' '}
                  <strong style={{ color: 'var(--fc-text-primary)' }}>Re-import Source</strong> above
                  (after reloading ForceCode Companion v0.2.1) to restore full line breaks and indentation.
                </span>
              </div>
            )}

          {submission.source_origin === 'forcecode_snapshot' && (
            <div
              className="flex items-start gap-2 border-b px-3 py-2 text-[11px]"
              style={{
                borderColor: 'var(--fc-border)',
                backgroundColor: 'rgba(255, 154, 54, 0.05)',
                color: 'var(--fc-text-secondary)',
              }}
            >
              <Info size={13} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-accent)' }} />
              <span>
                This snapshot captures the code handed off from ForceCode. If you modified it on
                Codeforces before clicking Submit there, import the official source above to replace it
                with the exact code Codeforces judged.
              </span>
            </div>
          )}

          {confirmLoadOpen && (
            <div
              className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-[11.5px]"
              style={{
                borderColor: 'var(--fc-accent-border)',
                backgroundColor: 'rgba(255, 154, 54, 0.09)',
                color: 'var(--fc-text-primary)',
              }}
            >
              <span>Replace your current {languageId.toUpperCase()} editor draft with this code?</span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" onClick={() => setConfirmLoadOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" size="sm" onClick={handleConfirmRestore}>
                  Confirm Load
                </Button>
              </div>
            </div>
          )}

          <div>
            <CodeEditor
              value={submission.source_code}
              language={languageId}
              theme={theme}
              readOnly
              lineWrapping={wordWrap}
              ariaLabel={`Source code for submission ${submission.submission_id}`}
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
            Historical submissions synced via <code>user.status</code> do not expose source code.
            ForceCode never fabricates or scrapes unauthorized private code.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {canImportSource && onImportSource && (
              <Button
                variant="primary"
                size="sm"
                loading={importingSource}
                disabled={!extensionReady || importingSource}
                onClick={() => onImportSource(submission)}
                title={
                  extensionReady
                    ? 'Open your official submission page via ForceCode Companion and store its source privately under your OIDC account'
                    : 'Install and enable ForceCode Companion extension (v0.2.0) to import your own source code'
                }
              >
                <Download size={12} />
                <span>{importingSource ? 'Importing…' : 'Import Source via Extension'}</span>
              </Button>
            )}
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
          {!canImportSource && (
            <p className="text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              Sign in with your own Codeforces OIDC account to import your personal submission source
              into private local storage.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
