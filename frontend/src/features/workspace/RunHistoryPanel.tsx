import { Clock, Code2, Cpu, RotateCcw, Trash2 } from 'lucide-react';
import { ApiExecutionRun, LanguageId } from '../../types';
import { Button } from '../../components/ui/Button';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

interface RunHistoryPanelProps {
  runs: ApiExecutionRun[];
  loading: boolean;
  error: string | null;
  onRestoreCode: (code: string, lang: LanguageId) => void;
  onDeleteRun: (runId: string) => void;
  onClearAll: () => void;
}

const STATUS_LABEL: Record<string, { text: string; color: string }> = {
  passed: { text: 'Sample Passed', color: 'var(--fc-success)' },
  completed: { text: 'Executed', color: 'var(--fc-accent-light)' },
  wrong_output: { text: 'Mismatch', color: 'var(--fc-danger)' },
  compile_error: { text: 'Compile Error', color: 'var(--fc-danger)' },
  runtime_error: { text: 'Runtime Error', color: 'var(--fc-danger)' },
  time_limit: { text: 'TLE', color: '#F59E0B' },
  memory_limit: { text: 'MLE', color: '#F59E0B' },
  provider_error: { text: 'Service Error', color: 'var(--fc-danger)' },
};

function toLanguageId(lang: string): LanguageId {
  if (lang === 'cpp17' || lang === 'cpp20' || lang === 'python3') return lang;
  return 'java21';
}

function formatTs(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function RunHistoryPanel({
  runs,
  loading,
  error,
  onRestoreCode,
  onDeleteRun,
  onClearAll,
}: RunHistoryPanelProps) {
  if (loading) {
    return <LoadingSkeleton rows={4} />;
  }

  return (
    <div className="flex flex-col gap-3" data-testid="run-history-panel">
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-[11px]"
        style={{
          borderColor: 'var(--fc-border)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
          color: 'var(--fc-text-secondary)',
        }}
      >
        <span>
          Local sandbox runs are stored separately from official Codeforces submissions and never
          count as solved problems.
        </span>
        {runs.length > 0 && (
          <Button variant="ghost" size="sm" onClick={onClearAll} aria-label="Clear all run history">
            <Trash2 size={11} />
            <span>Clear History</span>
          </Button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border px-3 py-2 text-[11.5px]"
          style={{ borderColor: 'rgba(239, 83, 80, 0.4)', color: 'var(--fc-text-primary)' }}
        >
          {error}
        </div>
      )}

      {runs.length === 0 ? (
        <EmptyState
          title="No local sandbox runs yet"
          description="Click Run in the editor toolbar or press Cmd+Enter / Ctrl+Enter to test your code against sample or custom inputs."
        />
      ) : (
        <div className="flex flex-col gap-2.5">
          {runs.map((run) => {
            const st = STATUS_LABEL[run.overall_status] ?? STATUS_LABEL.completed;
            return (
              <div
                key={run.run_id}
                className="rounded-[9px] border p-3"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11.5px] font-semibold" style={{ color: st.color }}>
                      {st.text}
                      {run.verifiable_count > 0 && ` (${run.passed_count}/${run.verifiable_count})`}
                    </span>
                    <span
                      className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9.5px]"
                      style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-secondary)' }}
                    >
                      <Cpu size={9} />
                      {run.provider} · {run.language_version}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onRestoreCode(run.source_code, toLanguageId(run.language))}
                      aria-label={`Restore code from run ${run.run_id}`}
                    >
                      <RotateCcw size={11} />
                      <span>Restore Code</span>
                    </Button>
                    <button
                      type="button"
                      onClick={() => onDeleteRun(run.run_id)}
                      aria-label={`Delete run ${run.run_id}`}
                      className="fc-focus cursor-pointer rounded p-1 hover:text-[var(--fc-danger)]"
                      style={{ color: 'var(--fc-text-muted)' }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                  <span className="inline-flex items-center gap-1">
                    <Clock size={10} />
                    {formatTs(run.created_at)}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Code2 size={10} />
                    Compare: {run.comparison_mode}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
