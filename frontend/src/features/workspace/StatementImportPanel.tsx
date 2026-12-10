import { FormEvent, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { importCompanionJson, saveProblemStatement } from '../../api/client';
import { ApiProblemStatement, SampleTestCase } from '../../types';
import { Button } from '../../components/ui/Button';

interface StatementImportPanelProps {
  problemId: string;
  defaultTitle: string;
  sourceUrl: string;
  existing?: ApiProblemStatement | null;
  onImported: (statement: ApiProblemStatement) => void;
  onClose: () => void;
}

export function StatementImportPanel({
  problemId,
  defaultTitle,
  sourceUrl,
  existing,
  onImported,
  onClose,
}: StatementImportPanelProps) {
  const [mode, setMode] = useState<'manual' | 'companion'>('manual');
  const [title, setTitle] = useState(existing?.title ?? defaultTitle);
  const [timeLimit, setTimeLimit] = useState(existing?.time_limit ?? '');
  const [memoryLimit, setMemoryLimit] = useState(existing?.memory_limit ?? '');
  const [statementText, setStatementText] = useState('');
  const [inputSpec, setInputSpec] = useState('');
  const [outputSpec, setOutputSpec] = useState('');
  const [notesText, setNotesText] = useState('');
  const [samples, setSamples] = useState<SampleTestCase[]>(
    existing?.samples.length ? existing.samples : [{ input: '', output: '' }],
  );
  const [companionRaw, setCompanionRaw] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toParagraphHtml = (text: string) =>
    text
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `<p>${p.replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`)
      .join('');

  const handleManualSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const cleanedSamples = samples.filter((s) => s.input !== '' || s.output !== '');
      const html =
        statementText.trim()
          ? toParagraphHtml(statementText)
          : existing?.statement_html ?? '<p>Manual sample test cases imported.</p>';

      const saved = await saveProblemStatement(problemId, {
        title: title.trim() || defaultTitle,
        time_limit: timeLimit.trim() || null,
        memory_limit: memoryLimit.trim() || null,
        statement_html: html,
        input_spec_html: inputSpec.trim() ? toParagraphHtml(inputSpec) : existing?.input_spec_html ?? null,
        output_spec_html: outputSpec.trim() ? toParagraphHtml(outputSpec) : existing?.output_spec_html ?? null,
        notes_html: notesText.trim() ? toParagraphHtml(notesText) : existing?.notes_html ?? null,
        samples: cleanedSamples,
        source_url: sourceUrl,
        import_source: 'manual',
      });
      onImported(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save imported statement.');
    } finally {
      setSaving(false);
    }
  };

  const handleCompanionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const parsed = JSON.parse(companionRaw);
      const saved = await importCompanionJson(parsed);
      onImported(saved);
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? 'Invalid Competitive Companion JSON.'
          : err instanceof Error
            ? err.message
            : 'Failed to import Competitive Companion payload.',
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="rounded-[10px] border p-4"
      style={{
        backgroundColor: 'rgba(255, 255, 255, 0.02)',
        borderColor: 'var(--fc-border-amber)',
      }}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('manual')}
            className="cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[10px] font-medium"
            style={{
              backgroundColor: mode === 'manual' ? 'var(--fc-accent-soft)' : 'transparent',
              borderColor: mode === 'manual' ? 'var(--fc-accent-border)' : 'var(--fc-border)',
              color: mode === 'manual' ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
            }}
          >
            Manual Statement &amp; Samples
          </button>
          <button
            type="button"
            onClick={() => setMode('companion')}
            className="cursor-pointer rounded-[6px] border px-2.5 py-1 font-mono text-[10px] font-medium"
            style={{
              backgroundColor: mode === 'companion' ? 'var(--fc-accent-soft)' : 'transparent',
              borderColor: mode === 'companion' ? 'var(--fc-accent-border)' : 'var(--fc-border)',
              color: mode === 'companion' ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
            }}
          >
            Competitive Companion JSON
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close import panel"
          className="fc-focus cursor-pointer rounded p-1 hover:text-[var(--fc-accent)]"
          style={{ color: 'var(--fc-text-muted)' }}
        >
          <X size={14} />
        </button>
      </div>

      {error && (
        <p role="alert" className="mb-3 rounded border px-2.5 py-1.5 text-[11px]" style={{ borderColor: 'rgba(239,83,80,0.4)', color: 'var(--fc-danger)' }}>
          {error}
        </p>
      )}

      {mode === 'manual' ? (
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              aria-label="Problem title"
              className="rounded border px-2.5 py-1.5 text-[12px] outline-none sm:col-span-1"
              style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
            />
            <input
              type="text"
              value={timeLimit}
              onChange={(e) => setTimeLimit(e.target.value)}
              placeholder="Time limit (e.g. 2 seconds)"
              aria-label="Time limit"
              className="rounded border px-2.5 py-1.5 text-[12px] outline-none"
              style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
            />
            <input
              type="text"
              value={memoryLimit}
              onChange={(e) => setMemoryLimit(e.target.value)}
              placeholder="Memory (e.g. 256 megabytes)"
              aria-label="Memory limit"
              className="rounded border px-2.5 py-1.5 text-[12px] outline-none"
              style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
            />
          </div>

          <textarea
            rows={3}
            value={statementText}
            onChange={(e) => setStatementText(e.target.value)}
            placeholder="Paste statement text (supports LaTeX like $$1 \le n \le 10^5$$)..."
            aria-label="Statement text"
            className="w-full rounded border p-2.5 font-mono text-[11.5px] outline-none"
            style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <textarea
              rows={2}
              value={inputSpec}
              onChange={(e) => setInputSpec(e.target.value)}
              placeholder="Input specification (optional)..."
              aria-label="Input specification"
              className="w-full rounded border p-2 font-mono text-[11.5px] outline-none"
              style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
            />
            <textarea
              rows={2}
              value={outputSpec}
              onChange={(e) => setOutputSpec(e.target.value)}
              placeholder="Output specification (optional)..."
              aria-label="Output specification"
              className="w-full rounded border p-2 font-mono text-[11.5px] outline-none"
              style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
            />
          </div>

          <textarea
            rows={2}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="Explanatory notes (optional)..."
            aria-label="Problem notes"
            className="w-full rounded border p-2 font-mono text-[11.5px] outline-none"
            style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
          />

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                Sample Test Cases
              </span>
              <button
                type="button"
                onClick={() => setSamples((prev) => [...prev, { input: '', output: '' }])}
                className="inline-flex cursor-pointer items-center gap-1 font-mono text-[10px]"
                style={{ color: 'var(--fc-accent)' }}
              >
                <Plus size={11} /> Add Sample
              </button>
            </div>
            {samples.map((s, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <textarea
                  rows={2}
                  value={s.input}
                  onChange={(e) =>
                    setSamples((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, input: e.target.value } : item)),
                    )
                  }
                  placeholder={`Sample ${idx + 1} input`}
                  className="rounded border p-2 font-mono text-[11px] outline-none"
                  style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
                />
                <div className="flex gap-1.5">
                  <textarea
                    rows={2}
                    value={s.output}
                    onChange={(e) =>
                      setSamples((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, output: e.target.value } : item)),
                      )
                    }
                    placeholder={`Sample ${idx + 1} output`}
                    className="flex-1 rounded border p-2 font-mono text-[11px] outline-none"
                    style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
                  />
                  {samples.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSamples((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove sample ${idx + 1}`}
                      className="cursor-pointer self-start rounded p-1.5 hover:text-[var(--fc-danger)]"
                      style={{ color: 'var(--fc-text-muted)' }}
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving}>
              Save to Local Cache
            </Button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleCompanionSubmit} className="flex flex-col gap-3">
          <p className="text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
            Competitive Companion users can point custom port to{' '}
            <code>http://127.0.0.1:8000/api/import/companion</code> or paste a Competitive
            Companion JSON payload below:
          </p>
          <textarea
            rows={5}
            value={companionRaw}
            onChange={(e) => setCompanionRaw(e.target.value)}
            placeholder='{"name":"E. Cardboard for Pictures","url":"https://codeforces.com/problemset/problem/1850/E","timeLimit":2000,"memoryLimit":256,"tests":[{"input":"...","output":"..."}]}'
            aria-label="Competitive Companion JSON"
            className="w-full rounded border p-2.5 font-mono text-[11px] outline-none"
            style={{ backgroundColor: 'var(--fc-bg-editor)', borderColor: 'var(--fc-border)', color: 'var(--fc-text-primary)' }}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={saving} disabled={!companionRaw.trim()}>
              Import Companion JSON
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
