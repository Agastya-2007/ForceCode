import { Check, Copy, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SampleTestCase } from '../../types';

interface TestCaseConsoleProps {
  samples: SampleTestCase[];
  customCases: SampleTestCase[];
  onAddCustomCase: () => void;
  onUpdateCustomCase: (index: number, next: SampleTestCase) => void;
  onRemoveCustomCase: (index: number) => void;
}

export function TestCaseConsole({
  samples,
  customCases,
  onAddCustomCase,
  onUpdateCustomCase,
  onRemoveCustomCase,
}: TestCaseConsoleProps) {
  const [activeSelection, setActiveSelection] = useState<string>(() =>
    samples.length > 0 ? 'sample-0' : 'custom-0',
  );
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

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

  return (
    <div
      className="border-t"
      style={{
        backgroundColor: 'var(--fc-bg-panel)',
        borderColor: 'var(--fc-border)',
      }}
    >
      {/* Console Case Selector Header */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-1.5"
        style={{
          borderColor: 'var(--fc-border)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Test case console">
          {samples.map((_, idx) => {
            const key = `sample-${idx}`;
            const active = activeSelection === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSelection(key)}
                className="fc-focus cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--fc-accent-border)' : 'transparent',
                  color: active ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
                }}
              >
                Case {idx + 1}
              </button>
            );
          })}

          {customCases.map((_, idx) => {
            const key = `custom-${idx}`;
            const active = activeSelection === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSelection(key)}
                className="fc-focus cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-medium transition-colors"
                style={{
                  backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                  borderColor: active ? 'var(--fc-accent-border)' : 'transparent',
                  color: active ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
                }}
              >
                Custom {customCases.length > 1 ? idx + 1 : ''}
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

        <span className="hidden font-mono text-[10px] sm:inline" style={{ color: 'var(--fc-text-muted)' }}>
          Execution pending Phase 7
        </span>
      </div>

      {/* Console Body */}
      <div className="p-3">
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
                className="max-h-28 overflow-auto rounded-[7px] border p-2.5 font-mono text-[12px] whitespace-pre"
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
                className="max-h-28 overflow-auto rounded-[7px] border p-2.5 font-mono text-[12px] whitespace-pre"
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
      </div>
    </div>
  );
}
