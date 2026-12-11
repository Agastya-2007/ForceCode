import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Cpu,
  HardDrive,
  Info,
  Loader2,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  ApiExecutionRun,
  ComparisonMode,
  ExecutionCaseInput,
  ExecutionCaseStatus,
  SampleTestCase,
} from '../../types';

interface TestCaseConsoleProps {
  samples: SampleTestCase[];
  customCases: SampleTestCase[];
  onAddCustomCase: () => void;
  onUpdateCustomCase: (index: number, next: SampleTestCase) => void;
  onRemoveCustomCase: (index: number) => void;
  comparisonMode: ComparisonMode;
  onChangeComparisonMode: (mode: ComparisonMode) => void;
  running: boolean;
  lastRun: ApiExecutionRun | null;
  runError: string | null;
  codeEditedSinceRun: boolean;
  privacyNotice?: string;
  onRunCases: (cases: ExecutionCaseInput[], scopeLabel: string) => void;
  onCancelRun: () => void;
}

const STATUS_META: Record<
  ExecutionCaseStatus | 'provider_error',
  { label: string; color: string; bg: string }
> = {
  passed: {
    label: 'Sample Passed',
    color: 'var(--fc-success)',
    bg: 'rgba(72, 187, 120, 0.12)',
  },
  completed: {
    label: 'Execution Completed',
    color: 'var(--fc-accent-light)',
    bg: 'var(--fc-accent-soft)',
  },
  wrong_output: {
    label: 'Sample Output Mismatch',
    color: 'var(--fc-danger)',
    bg: 'rgba(239, 83, 80, 0.12)',
  },
  compile_error: {
    label: 'Compilation Error',
    color: 'var(--fc-danger)',
    bg: 'rgba(239, 83, 80, 0.12)',
  },
  runtime_error: {
    label: 'Runtime Error',
    color: 'var(--fc-danger)',
    bg: 'rgba(239, 83, 80, 0.12)',
  },
  time_limit: {
    label: 'Time Limit Exceeded',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.12)',
  },
  memory_limit: {
    label: 'Memory Limit Exceeded',
    color: '#F59E0B',
    bg: 'rgba(245, 158, 11, 0.12)',
  },
  provider_error: {
    label: 'Provider Error',
    color: 'var(--fc-danger)',
    bg: 'rgba(239, 83, 80, 0.12)',
  },
};

export function TestCaseConsole({
  samples,
  customCases,
  onAddCustomCase,
  onUpdateCustomCase,
  onRemoveCustomCase,
  comparisonMode,
  onChangeComparisonMode,
  running,
  lastRun,
  runError,
  codeEditedSinceRun,
  privacyNotice,
  onRunCases,
  onCancelRun,
}: TestCaseConsoleProps) {
  const [activeSelection, setActiveSelection] = useState<string>(() =>
    samples.length > 0 ? 'sample-0' : 'custom-0',
  );
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);
  const [diagExpanded, setDiagExpanded] = useState(true);

  useEffect(() => {
    if (samples.length > 0 && activeSelection.startsWith('sample-')) {
      const idx = Number(activeSelection.replace('sample-', ''));
      if (idx >= samples.length) {
        setActiveSelection('sample-0');
      }
    } else if (samples.length > 0 && activeSelection === 'custom-0' && customCases[0]?.input === '') {
      setActiveSelection('sample-0');
    } else if (samples.length === 0 && activeSelection.startsWith('sample-')) {
      setActiveSelection('custom-0');
    }
  }, [samples.length]);

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTarget(key);
      setTimeout(() => setCopiedTarget(null), 1200);
    } catch {
      // Clipboard unavailable in headless env
    }
  };

  const handleLoadIntoCustom = (sample: SampleTestCase) => {
    onUpdateCustomCase(0, { ...sample });
    setActiveSelection('custom-0');
  };

  const isSample = activeSelection.startsWith('sample-');
  const activeIdx = Number(activeSelection.split('-')[1] ?? '0');
  const activeSample = isSample ? samples[activeIdx] : undefined;
  const activeCustom = !isSample ? customCases[activeIdx] ?? customCases[0] : undefined;

  const activeCaseLabel = isSample
    ? `Case ${activeIdx + 1}`
    : `Custom${customCases.length > 1 ? ` ${activeIdx + 1}` : ''}`;

  const matchedResult = lastRun?.cases.find((c) => c.label === activeCaseLabel) ?? lastRun?.cases[0] ?? null;

  const runCurrentCase = () => {
    if (isSample && activeSample) {
      onRunCases(
        [
          {
            label: `Case ${activeIdx + 1}`,
            input: activeSample.input,
            expected_output: activeSample.output,
            is_custom: false,
          },
        ],
        `Case ${activeIdx + 1}`,
      );
      return;
    }
    const cust = activeCustom ?? { input: '', output: '' };
    onRunCases(
      [
        {
          label: activeCaseLabel,
          input: cust.input,
          expected_output: cust.output.trim() === '' ? null : cust.output,
          is_custom: true,
        },
      ],
      activeCaseLabel,
    );
  };

  const runAllSamples = () => {
    if (samples.length === 0) return;
    onRunCases(
      samples.map((s, idx) => ({
        label: `Case ${idx + 1}`,
        input: s.input,
        expected_output: s.output,
        is_custom: false,
      })),
      'All Samples',
    );
  };

  const runAllCustom = () => {
    onRunCases(
      customCases.map((c, idx) => ({
        label: `Custom${customCases.length > 1 ? ` ${idx + 1}` : ''}`,
        input: c.input,
        expected_output: c.output.trim() === '' ? null : c.output,
        is_custom: true,
      })),
      'Custom Cases',
    );
  };

  const overallMeta = lastRun ? STATUS_META[lastRun.overall_status] ?? STATUS_META.completed : null;
  const compileText = matchedResult?.compile_output || lastRun?.cases.find((c) => c.compile_output)?.compile_output || '';

  return (
    <div
      className="flex max-h-[48%] flex-col overflow-y-auto border-t"
      style={{
        backgroundColor: 'var(--fc-bg-panel)',
        borderColor: 'var(--fc-border)',
      }}
      data-testid="test-case-console"
    >
      {/* Console Case Selector + Quick Execution Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-1.5"
        style={{
          borderColor: 'var(--fc-border)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Test case console">
          {samples.map((_, idx) => {
            const label = `Case ${idx + 1}`;
            const key = `sample-${idx}`;
            const active = activeSelection === key;
            const res = lastRun?.cases.find((c) => c.label === label);
            const dotColor = res ? STATUS_META[res.status]?.color : undefined;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSelection(key)}
                className="fc-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--fc-accent-border)' : 'transparent',
                  color: active ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
                }}
              >
                {dotColor && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: dotColor }}
                  />
                )}
                <span>{label}</span>
              </button>
            );
          })}

          {customCases.map((_, idx) => {
            const label = `Custom${customCases.length > 1 ? ` ${idx + 1}` : ''}`;
            const key = `custom-${idx}`;
            const active = activeSelection === key;
            const res = lastRun?.cases.find((c) => c.label === label);
            const dotColor = res ? STATUS_META[res.status]?.color : undefined;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSelection(key)}
                className="fc-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--fc-accent-border)' : 'transparent',
                  color: active ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
                }}
              >
                {dotColor && (
                  <span
                    aria-hidden="true"
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: dotColor }}
                  />
                )}
                <span>Custom {customCases.length > 1 ? idx + 1 : ''}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              const nextIdx = customCases.length;
              onAddCustomCase();
              setActiveSelection(`custom-${nextIdx}`);
            }}
            aria-label="Add custom test case"
            className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[6px] border px-2 py-1 font-mono text-[10px] transition-colors hover:border-[var(--fc-border-amber)]"
            style={{
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-muted)',
            }}
          >
            <Plus size={11} />
            <span>Custom</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Output Comparison Policy Toggle */}
          <button
            type="button"
            onClick={() =>
              onChangeComparisonMode(comparisonMode === 'normalized' ? 'exact' : 'normalized')
            }
            title="Toggle whitespace comparison policy: Normalized strips trailing spaces/newlines per line; Exact requires byte-for-byte equality."
            className="fc-focus cursor-pointer rounded-[6px] border px-2 py-0.5 font-mono text-[10px]"
            style={{
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-secondary)',
            }}
          >
            Compare: {comparisonMode === 'normalized' ? 'Normalized' : 'Exact'}
          </button>

          {running ? (
            <button
              type="button"
              onClick={onCancelRun}
              className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[6px] border px-2.5 py-0.5 font-mono text-[10px] font-medium"
              style={{
                borderColor: 'rgba(239, 83, 80, 0.45)',
                backgroundColor: 'rgba(239, 83, 80, 0.12)',
                color: 'var(--fc-danger)',
              }}
            >
              <Square size={10} />
              <span>Cancel Run</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={runCurrentCase}
                className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[6px] border px-2 py-0.5 font-mono text-[10px] hover:border-[var(--fc-border-amber)]"
                style={{
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-accent-light)',
                }}
              >
                <Play size={10} />
                <span>Run {activeCaseLabel}</span>
              </button>
              {samples.length > 1 && (
                <button
                  type="button"
                  onClick={runAllSamples}
                  className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[6px] border px-2 py-0.5 font-mono text-[10px] hover:border-[var(--fc-border-amber)]"
                  style={{
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-secondary)',
                  }}
                >
                  <span>Run All Samples</span>
                </button>
              )}
              {customCases.length > 1 && !isSample && (
                <button
                  type="button"
                  onClick={runAllCustom}
                  className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[6px] border px-2 py-0.5 font-mono text-[10px] hover:border-[var(--fc-border-amber)]"
                  style={{
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-secondary)',
                  }}
                >
                  <span>Run All Custom</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Console Body */}
      <div className="flex flex-col gap-3 p-3">
        {/* Case Input / Expected Output Editor */}
        {isSample && activeSample ? (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                  Sample Input
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadIntoCustom(activeSample)}
                    className="fc-focus cursor-pointer font-mono text-[10px] hover:text-[var(--fc-accent)]"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    Load into Custom
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(activeSample.input, `in-${activeIdx}`)}
                    aria-label="Copy sample input"
                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    {copiedTarget === `in-${activeIdx}` ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedTarget === `in-${activeIdx}` ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
              <pre
                className="max-h-24 overflow-auto rounded-[7px] border p-2.5 font-mono text-[12px] whitespace-pre"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                }}
              >
                {activeSample.input}
              </pre>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                  Expected Output
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(activeSample.output, `out-${activeIdx}`)}
                  aria-label="Copy expected output"
                  className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                  style={{ color: 'var(--fc-text-secondary)' }}
                >
                  {copiedTarget === `out-${activeIdx}` ? <Check size={11} /> : <Copy size={11} />}
                  <span>{copiedTarget === `out-${activeIdx}` ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <pre
                className="max-h-24 overflow-auto rounded-[7px] border p-2.5 font-mono text-[12px] whitespace-pre"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                }}
              >
                {activeSample.output}
              </pre>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div>
              <div className="mb-1 flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                  Custom Input (stdin)
                </span>
                {customCases.length > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      onRemoveCustomCase(activeIdx);
                      setActiveSelection('custom-0');
                    }}
                    aria-label="Remove custom test case"
                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-danger)]"
                    style={{ color: 'var(--fc-text-muted)' }}
                  >
                    <Trash2 size={11} />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <textarea
                aria-label="Custom test input"
                rows={3}
                placeholder="Paste sample or custom stdin here..."
                value={activeCustom?.input ?? ''}
                onChange={(e) =>
                  onUpdateCustomCase(activeIdx, {
                    input: e.target.value,
                    output: activeCustom?.output ?? '',
                  })
                }
                className="fc-focus w-full resize-none rounded-[7px] border p-2.5 font-mono text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
            </div>

            <div>
              <span className="mb-1 block font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                Expected Output (Optional)
              </span>
              <textarea
                aria-label="Custom expected output"
                rows={3}
                placeholder="Optional expected stdout..."
                value={activeCustom?.output ?? ''}
                onChange={(e) =>
                  onUpdateCustomCase(activeIdx, {
                    input: activeCustom?.input ?? '',
                    output: e.target.value,
                  })
                }
                className="fc-focus w-full resize-none rounded-[7px] border p-2.5 font-mono text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
            </div>
          </div>
        )}

        {/* Running Indicator */}
        {running && (
          <div
            role="status"
            className="flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-[11.5px]"
            style={{
              backgroundColor: 'var(--fc-accent-soft)',
              borderColor: 'var(--fc-accent-border)',
              color: 'var(--fc-accent-light)',
            }}
          >
            <span className="inline-flex items-center gap-2">
              <Loader2 size={13} className="animate-spin" />
              <span>Executing code in isolated remote sandbox...</span>
            </span>
            <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
              Please wait
            </span>
          </div>
        )}

        {/* Provider / Validation Error */}
        {!running && runError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[8px] border px-3 py-2 text-[11.5px]"
            style={{
              backgroundColor: 'rgba(239, 83, 80, 0.09)',
              borderColor: 'rgba(239, 83, 80, 0.4)',
              color: 'var(--fc-text-primary)',
            }}
          >
            <AlertTriangle size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-danger)' }} />
            <div className="min-w-0 flex-1">
              <p className="font-medium">Execution Service Unavailable / Rejected</p>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                {runError}
              </p>
            </div>
          </div>
        )}

        {/* Execution Output Panel */}
        {!running && lastRun && overallMeta && (
          <div
            className="flex flex-col gap-2.5 rounded-[9px] border p-3"
            style={{
              backgroundColor: 'var(--fc-bg-editor)',
              borderColor: 'var(--fc-border-strong)',
            }}
            data-testid="execution-result-panel"
          >
            {/* Header Summary + Provider Telemetry */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className="rounded border px-2 py-0.5 font-mono text-[11px] font-semibold"
                  style={{
                    color: overallMeta.color,
                    backgroundColor: overallMeta.bg,
                    borderColor: overallMeta.color,
                  }}
                >
                  {overallMeta.label}
                  {lastRun.verifiable_count > 0 &&
                    lastRun.overall_status !== 'compile_error' &&
                    ` (${lastRun.passed_count}/${lastRun.verifiable_count})`}
                </span>

                <span
                  className="inline-flex items-center gap-1 font-mono text-[10px]"
                  style={{ color: 'var(--fc-text-secondary)' }}
                >
                  <Cpu size={11} style={{ color: 'var(--fc-accent)' }} />
                  {lastRun.provider === 'judge0'
                    ? 'Judge0 CE'
                    : lastRun.provider === 'wandbox'
                      ? 'Wandbox (Fallback)'
                      : lastRun.provider}{' '}
                  · {lastRun.language_version}
                </span>

                {matchedResult?.time_ms !== null && matchedResult?.time_ms !== undefined && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                    <Clock size={10} />
                    {matchedResult.time_ms} ms
                  </span>
                )}

                {matchedResult?.memory_kb !== null && matchedResult?.memory_kb !== undefined && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                    <HardDrive size={10} />
                    {matchedResult.memory_kb.toLocaleString()} KB
                  </span>
                )}
              </div>

              {codeEditedSinceRun && (
                <span className="font-mono text-[10px]" style={{ color: '#F59E0B' }}>
                  Code modified since last run
                </span>
              )}
            </div>

            {/* Expandable Compile Diagnostics */}
            {compileText.trim() && (
              <div className="rounded-[7px] border" style={{ borderColor: 'rgba(239, 83, 80, 0.35)' }}>
                <div
                  className="flex items-center justify-between px-2.5 py-1.5"
                  style={{ backgroundColor: 'rgba(239, 83, 80, 0.08)' }}
                >
                  <button
                    type="button"
                    onClick={() => setDiagExpanded((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[10px] font-semibold"
                    style={{ color: 'var(--fc-danger)' }}
                  >
                    {diagExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    <span>Compiler Diagnostics</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopy(compileText, 'compile-err')}
                    aria-label="Copy compiler error"
                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    {copiedTarget === 'compile-err' ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedTarget === 'compile-err' ? 'Copied' : 'Copy Error'}</span>
                  </button>
                </div>
                {diagExpanded && (
                  <pre className="max-h-36 overflow-auto p-2.5 font-mono text-[11px] whitespace-pre-wrap" style={{ color: '#FCA5A5' }}>
                    {compileText}
                  </pre>
                )}
              </div>
            )}

            {/* Side-by-Side Actual Output vs Expected Output */}
            {matchedResult && !compileText.trim() && (
              <div
                className={
                  matchedResult.expected_output !== null && matchedResult.expected_output !== ''
                    ? 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
                    : 'flex flex-col gap-2'
                }
              >
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                      Actual Output ({matchedResult.label})
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(matchedResult.actual_output, 'actual-out')}
                      aria-label="Copy actual output"
                      className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                      style={{ color: 'var(--fc-text-secondary)' }}
                    >
                      {copiedTarget === 'actual-out' ? <Check size={11} /> : <Copy size={11} />}
                      <span>{copiedTarget === 'actual-out' ? 'Copied' : 'Copy Output'}</span>
                    </button>
                  </div>
                  <pre
                    className="max-h-28 overflow-auto rounded-[6px] border p-2 font-mono text-[12px] whitespace-pre"
                    style={{
                      backgroundColor: 'var(--fc-bg-panel)',
                      borderColor: 'var(--fc-border)',
                    }}
                  >
                    {matchedResult.actual_output || '(empty stdout)'}
                  </pre>
                </div>

                {matchedResult.expected_output !== null && matchedResult.expected_output !== '' && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                        Expected Output
                      </span>
                      {matchedResult.whitespace_only_diff && (
                        <span className="font-mono text-[9.5px]" style={{ color: '#F59E0B' }}>
                          Whitespace differs
                        </span>
                      )}
                    </div>
                    <pre
                      className="max-h-28 overflow-auto rounded-[6px] border p-2 font-mono text-[12px] whitespace-pre"
                      style={{
                        backgroundColor: 'var(--fc-bg-panel)',
                        borderColor: 'var(--fc-border)',
                      }}
                    >
                      {matchedResult.expected_output}
                    </pre>
                  </div>
                )}
              </div>
            )}

            {/* Runtime stderr */}
            {matchedResult?.stderr?.trim() && (
              <div className="rounded-[6px] border p-2" style={{ borderColor: 'rgba(239, 83, 80, 0.35)' }}>
                <div className="mb-1 flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-danger)' }}>
                    Standard Error (stderr)
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy(matchedResult.stderr, 'stderr')}
                    aria-label="Copy runtime error"
                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10px]"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    {copiedTarget === 'stderr' ? <Check size={11} /> : <Copy size={11} />}
                    <span>{copiedTarget === 'stderr' ? 'Copied' : 'Copy Error'}</span>
                  </button>
                </div>
                <pre className="max-h-24 overflow-auto font-mono text-[11px] whitespace-pre-wrap" style={{ color: '#FCA5A5' }}>
                  {matchedResult.stderr}
                </pre>
              </div>
            )}

            {/* Honest Scope & Multi-Valid-Output Disclaimer */}
            <p className="flex items-start gap-1.5 text-[10.5px]" style={{ color: 'var(--fc-text-muted)' }}>
              <Info size={12} className="mt-0.5 shrink-0" />
              <span>
                Remote sandbox run only (not an official Codeforces judge verdict). Constructive,
                interactive, or special-checker problems can have multiple valid outputs.
              </span>
            </p>
          </div>
        )}

        {/* Privacy Notice Footer */}
        <p className="font-mono text-[9.5px]" style={{ color: 'var(--fc-text-muted)' }}>
          {privacyNotice ??
            'Running sends only source code, language, and test inputs to the remote sandbox (Judge0 CE / Wandbox). Notes & personal data stay local.'}
        </p>
      </div>
    </div>
  );
}
