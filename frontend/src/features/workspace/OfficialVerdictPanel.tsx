import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { ApiSubmissionIntent } from '../../types';
import { getCodeforcesSubmissionUrl } from '../../services/submissionStore';
import { Button } from '../../components/ui/Button';

interface OfficialVerdictPanelProps {
  intent: ApiSubmissionIntent | null;
  submitError: string | null;
  prefillCompiler: string | null;
  trackingBusy: boolean;
  importingSource: boolean;
  extensionReady: boolean;
  onRefreshTracking: () => void;
  onConfirmCandidate: (submissionId: number) => void;
  onCancelTracking: () => void;
  onReopenSubmitPage: () => void;
  onImportOfficialSource?: (submissionId: number) => void;
  onOpenSubmissionDetail?: (submissionId: number) => void;
  onDismissError: () => void;
}

function formatVerdictTitle(intent: ApiSubmissionIntent): string {
  if (intent.status === 'awaiting_submission') return 'Awaiting Confirmation on Codeforces';
  if (intent.status === 'needs_confirmation') return 'Confirm Official Submission ID';
  if (intent.status === 'in_queue') return 'In Queue';
  if (intent.status === 'testing') return 'Testing';
  if (intent.status === 'cancelled') return 'Local Tracking Stopped';

  const v = (intent.verdict ?? '').toUpperCase();
  if (v === 'OK') return 'Accepted';
  if (v === 'WRONG_ANSWER') return 'Wrong Answer';
  if (v === 'COMPILATION_ERROR') return 'Compilation Error';
  if (v === 'RUNTIME_ERROR') return 'Runtime Error';
  if (v === 'TIME_LIMIT_EXCEEDED') return 'Time Limit Exceeded';
  if (v === 'MEMORY_LIMIT_EXCEEDED') return 'Memory Limit Exceeded';
  if (v) return v.replace(/_/g, ' ');
  return 'Official Submission Update';
}

function getVerdictAccent(intent: ApiSubmissionIntent): string {
  if (intent.status === 'terminal') {
    return intent.verdict === 'OK' ? 'var(--fc-success)' : 'var(--fc-danger)';
  }
  if (intent.status === 'in_queue' || intent.status === 'testing') {
    return 'var(--fc-accent)';
  }
  if (intent.status === 'needs_confirmation') {
    return 'var(--fc-accent-light)';
  }
  return 'var(--fc-text-secondary)';
}

function formatMemory(bytes: number | null): string {
  if (bytes === null) return '—';
  const kb = Math.round(bytes / 1024);
  return kb >= 1024 ? `${(kb / 1024).toFixed(2)} MB` : `${kb} KB`;
}

export function OfficialVerdictPanel({
  intent,
  submitError,
  prefillCompiler,
  trackingBusy,
  importingSource,
  extensionReady,
  onRefreshTracking,
  onConfirmCandidate,
  onCancelTracking,
  onReopenSubmitPage,
  onImportOfficialSource,
  onOpenSubmissionDetail,
  onDismissError,
}: OfficialVerdictPanelProps) {
  const [copiedManual, setCopiedManual] = useState(false);

  if (!intent && !submitError) return null;

  const handleCopyHandoff = async () => {
    if (!intent) return;
    try {
      await navigator.clipboard.writeText(intent.handoff_source_code);
      setCopiedManual(true);
      setTimeout(() => setCopiedManual(false), 1400);
    } catch {
      // Clipboard unavailable in headless environments
    }
  };

  const cfSubmissionUrl =
    intent?.official_submission_id && intent.official_submission_id > 0
      ? getCodeforcesSubmissionUrl(intent.contest_id, intent.official_submission_id)
      : intent?.submit_url;

  return (
    <div
      data-testid="official-verdict-panel"
      className="rounded-[12px] border p-3.5 transition-all duration-200"
      style={{
        background:
          'linear-gradient(135deg, rgba(255, 154, 54, 0.06), rgba(16, 17, 22, 0.92))',
        borderColor: submitError
          ? 'rgba(239, 83, 80, 0.45)'
          : intent?.status === 'terminal' && intent.verdict === 'OK'
            ? 'rgba(62, 207, 142, 0.42)'
            : 'var(--fc-accent-border)',
      }}
    >
      {submitError && (
        <div className="flex flex-wrap items-start justify-between gap-2 pb-2">
          <div className="flex items-start gap-2 text-[12px]" style={{ color: '#ffb4b4' }}>
            <ShieldAlert size={15} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-danger)' }} />
            <span>{submitError}</span>
          </div>
          <div className="flex items-center gap-1.5">
            {intent && (
              <>
                <Button variant="secondary" size="sm" onClick={handleCopyHandoff}>
                  {copiedManual ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copiedManual ? 'Code Copied' : 'Copy Code'}</span>
                </Button>
                <a
                  href={intent.submit_url}
                  target="_blank"
                  rel="noreferrer"
                  className="fc-focus inline-flex items-center gap-1 rounded-[7px] border px-2.5 py-1 text-[11px] font-medium"
                  style={{
                    borderColor: 'var(--fc-accent-border)',
                    color: 'var(--fc-accent-light)',
                  }}
                >
                  <span>Open Submit Page</span>
                  <ExternalLink size={11} />
                </a>
              </>
            )}
            <button
              type="button"
              onClick={onDismissError}
              className="rounded px-2 py-1 text-[11px] hover:bg-white/5"
              style={{ color: 'var(--fc-text-muted)' }}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {intent && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {intent.status === 'in_queue' || intent.status === 'testing' ? (
                <Loader2 size={15} className="animate-spin" style={{ color: 'var(--fc-accent)' }} />
              ) : intent.status === 'terminal' && intent.verdict === 'OK' ? (
                <CheckCircle2 size={15} style={{ color: 'var(--fc-success)' }} />
              ) : intent.status === 'terminal' ? (
                <XCircle size={15} style={{ color: 'var(--fc-danger)' }} />
              ) : intent.status === 'needs_confirmation' ? (
                <AlertTriangle size={15} style={{ color: 'var(--fc-accent-light)' }} />
              ) : (
                <Clock size={15} style={{ color: 'var(--fc-accent)' }} />
              )}

              <span
                className="font-display text-[13.5px] font-bold"
                style={{ color: getVerdictAccent(intent) }}
              >
                {formatVerdictTitle(intent)}
              </span>

              <span
                className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
                style={{
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-secondary)',
                }}
              >
                @{intent.cf_handle} · {intent.problem_id} · {prefillCompiler || intent.language_label}
              </span>

              {intent.linkage_mode !== 'unlinked' && (
                <span
                  className="rounded border px-1.5 py-0.5 font-mono text-[9.5px] uppercase"
                  style={{
                    borderColor: 'var(--fc-accent-border)',
                    backgroundColor: 'var(--fc-accent-soft)',
                    color: 'var(--fc-accent-light)',
                  }}
                >
                  {intent.linkage_mode === 'browser_exact'
                    ? 'Exact Browser Capture'
                    : 'User-Confirmed ID'}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {intent.official_submission_id && cfSubmissionUrl && (
                <a
                  href={cfSubmissionUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="fc-focus inline-flex items-center gap-1 rounded border px-2 py-1 font-mono text-[10.5px] hover:border-[var(--fc-border-amber)]"
                  style={{
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-secondary)',
                  }}
                >
                  <span>CF #{intent.official_submission_id}</span>
                  <ExternalLink size={10} />
                </a>
              )}

              {(intent.status === 'awaiting_submission' ||
                intent.status === 'in_queue' ||
                intent.status === 'testing') && (
                <>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={onRefreshTracking}
                    loading={trackingBusy}
                  >
                    <RefreshCw size={11} />
                    <span>
                      {intent.status === 'awaiting_submission'
                        ? 'Check Codeforces'
                        : 'Refresh Verdict'}
                    </span>
                  </Button>
                  {intent.status === 'awaiting_submission' && extensionReady && (
                    <Button variant="ghost" size="sm" onClick={onReopenSubmitPage}>
                      <ExternalLink size={11} />
                      <span>Open CF Form</span>
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={onCancelTracking}>
                    <span>Stop Tracking</span>
                  </Button>
                </>
              )}
            </div>
          </div>

          <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
            {intent.status_note}
          </p>

          {/* Metrics Row once an official submission is linked */}
          {intent.official_submission_id && (
            <div className="grid grid-cols-2 gap-2 rounded-[8px] border p-2.5 text-[11px] sm:grid-cols-5"
              style={{
                backgroundColor: 'rgba(0, 0, 0, 0.24)',
                borderColor: 'var(--fc-border)',
              }}
            >
              <div>
                <div className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>Submission</div>
                <div className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>#{intent.official_submission_id}</div>
              </div>
              <div>
                <div className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>Compiler</div>
                <div className="truncate font-mono" style={{ color: 'var(--fc-text-primary)' }}>{intent.programming_language || intent.language_label}</div>
              </div>
              <div>
                <div className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>Runtime</div>
                <div className="font-mono" style={{ color: 'var(--fc-text-primary)' }}>{intent.time_consumed_millis !== null ? `${intent.time_consumed_millis} ms` : '—'}</div>
              </div>
              <div>
                <div className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>Memory</div>
                <div className="font-mono" style={{ color: 'var(--fc-text-primary)' }}>{formatMemory(intent.memory_consumed_bytes)}</div>
              </div>
              <div>
                <div className="font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>Passed Tests</div>
                <div className="font-mono" style={{ color: 'var(--fc-text-primary)' }}>{intent.passed_test_count !== null ? intent.passed_test_count : '—'}</div>
              </div>
            </div>
          )}

          {/* Terminal quick actions: import verified CF source or view full detail */}
          {intent.status === 'terminal' && intent.official_submission_id && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <span className="font-mono text-[10.5px]" style={{ color: 'var(--fc-text-muted)' }}>
                Recorded handoff snapshot may differ if edited on Codeforces before submitting.
              </span>
              <div className="flex items-center gap-2">
                {onImportOfficialSource && extensionReady && (
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={importingSource}
                    onClick={() => onImportOfficialSource(intent.official_submission_id!)}
                  >
                    <Download size={11} />
                    <span>Import Official Source</span>
                  </Button>
                )}
                {onOpenSubmissionDetail && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenSubmissionDetail(intent.official_submission_id!)}
                  >
                    <span>View in Submissions</span>
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Candidate Selection when automatic exact capture wasn't possible */}
          {intent.status === 'needs_confirmation' && intent.candidates.length > 0 && (
            <div
              className="rounded-[9px] border p-2.5"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.02)',
                borderColor: 'var(--fc-border)',
              }}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] uppercase tracking-wider" style={{ color: 'var(--fc-accent-light)' }}>
                  Confirm Which Official Submission Matches This Handoff
                </span>
                <Button variant="ghost" size="sm" onClick={onCancelTracking}>
                  <span>Dismiss / Cancel</span>
                </Button>
              </div>
              <div className="flex flex-col gap-1.5">
                {intent.candidates.map((cand) => (
                  <div
                    key={cand.submission_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-[7px] border px-2.5 py-2 text-[11.5px]"
                    style={{
                      backgroundColor: 'var(--fc-bg-surface)',
                      borderColor: 'var(--fc-border)',
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono">
                      <span className="font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                        #{cand.submission_id}
                      </span>
                      <span
                        style={{
                          color:
                            cand.verdict === 'OK'
                              ? 'var(--fc-success)'
                              : cand.verdict === 'TESTING' || !cand.verdict
                                ? 'var(--fc-accent)'
                                : 'var(--fc-danger)',
                        }}
                      >
                        {cand.verdict ?? 'IN QUEUE'}
                      </span>
                      <span style={{ color: 'var(--fc-text-secondary)' }}>
                        {cand.programming_language}
                      </span>
                      <span style={{ color: 'var(--fc-text-muted)' }}>
                        {new Date(cand.creation_time_seconds * 1000).toLocaleTimeString()}
                      </span>
                    </div>
                    <Button
                      variant="primary"
                      size="sm"
                      loading={trackingBusy}
                      onClick={() => onConfirmCandidate(cand.submission_id)}
                    >
                      <span>Confirm #{cand.submission_id}</span>
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
