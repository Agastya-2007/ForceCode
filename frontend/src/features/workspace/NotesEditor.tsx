import { Check, Clock, Code2, Eye, Lock, Pencil, Save, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { deleteProblemNote, getProblemNote, saveProblemNote } from '../../api/client';
import { StatementRenderer } from '../../components/StatementRenderer';
import { Button } from '../../components/ui/Button';
import { useOptionalAuth } from '../../hooks/useAuth';
import { ANONYMOUS_OWNER_ID, getNoteMirrorKey } from '../../utils/draftStorage';

interface NotesEditorProps {
  problemId: string;
}

interface NoteDraftState {
  approach: string;
  mistakes: string;
  time_complexity: string;
  space_complexity: string;
  code_snippet: string;
  content_markdown: string;
}

const EMPTY_DRAFT: NoteDraftState = {
  approach: '',
  mistakes: '',
  time_complexity: '',
  space_complexity: '',
  code_snippet: '',
  content_markdown: '',
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatInlineMarkdown(escapedText: string): string {
  return escapedText
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
}

/**
 * Converts Markdown (headings, fenced code blocks, lists, inline formatting)
 * to HTML while keeping LaTeX delimiters intact for StatementRenderer (DOMPurify + KaTeX).
 */
export function markdownToHtml(md: string): string {
  if (!md.trim()) return '';
  const codeBlocks: string[] = [];
  const withPlaceholders = md.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_m, lang, body) => {
    const idx = codeBlocks.length;
    const safeLang = lang ? ` data-lang="${escapeHtml(lang)}"` : '';
    codeBlocks.push(`<pre${safeLang}><code>${escapeHtml(body.replace(/\n$/, ''))}</code></pre>`);
    return `\n@@CODEBLOCK_${idx}@@\n`;
  });

  const lines = withPlaceholders.split('\n');
  const htmlParts: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      htmlParts.push('</ul>');
      inList = false;
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const blockMatch = /^@@CODEBLOCK_(\d+)@@$/.exec(trimmed);
    if (blockMatch) {
      closeList();
      htmlParts.push(codeBlocks[Number(blockMatch[1])] ?? '');
      continue;
    }

    if (!trimmed) {
      closeList();
      continue;
    }

    if (trimmed.startsWith('### ')) {
      closeList();
      htmlParts.push(`<h4>${formatInlineMarkdown(escapeHtml(trimmed.slice(4)))}</h4>`);
    } else if (trimmed.startsWith('## ')) {
      closeList();
      htmlParts.push(`<h3>${formatInlineMarkdown(escapeHtml(trimmed.slice(3)))}</h3>`);
    } else if (trimmed.startsWith('# ')) {
      closeList();
      htmlParts.push(`<h2>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</h2>`);
    } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      if (!inList) {
        htmlParts.push('<ul>');
        inList = true;
      }
      htmlParts.push(`<li>${formatInlineMarkdown(escapeHtml(trimmed.slice(2)))}</li>`);
    } else {
      closeList();
      htmlParts.push(`<p>${formatInlineMarkdown(escapeHtml(line))}</p>`);
    }
  }
  closeList();
  return htmlParts.join('\n');
}

function formatLastEdited(iso: string | null): string {
  if (!iso) return 'Not saved yet';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function NotesEditor({ problemId }: NotesEditorProps) {
  const { ownerKey, loading: authLoading } = useOptionalAuth();
  const [draft, setDraft] = useState<NoteDraftState>(EMPTY_DRAFT);
  const [mode, setMode] = useState<'write' | 'split' | 'preview'>('write');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [hasStoredNote, setHasStoredNote] = useState(false);
  const autoSaveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    setLoading(true);
    setSaveError(null);
    setDirty(false);

    getProblemNote(problemId, controller.signal)
      .then((note) => {
        if (note.exists) {
          setDraft({
            approach: note.approach,
            mistakes: note.mistakes,
            time_complexity: note.time_complexity,
            space_complexity: note.space_complexity,
            code_snippet: note.code_snippet,
            content_markdown: note.content_markdown,
          });
          setLastUpdated(note.updated_at);
          setHasStoredNote(true);
        } else {
          // Check for legacy browser-only Phase 5 draft only when in anonymous local mode
          const legacyRaw =
            ownerKey === ANONYMOUS_OWNER_ID
              ? window.localStorage.getItem(`fc_notes_${problemId}`)
              : null;
          const hasLegacy =
            legacyRaw &&
            !legacyRaw.includes('SQLite sync arrives in Phase 6');
          setDraft({
            ...EMPTY_DRAFT,
            content_markdown: hasLegacy ? legacyRaw : '',
          });
          setLastUpdated(null);
          setHasStoredNote(false);
        }
      })
      .catch(() => {
        const mirror = window.localStorage.getItem(getNoteMirrorKey(ownerKey, problemId));
        if (mirror) {
          try {
            const parsed = JSON.parse(mirror) as NoteDraftState;
            setDraft({ ...EMPTY_DRAFT, ...parsed });
          } catch {
            setDraft(EMPTY_DRAFT);
          }
        } else {
          setDraft(EMPTY_DRAFT);
        }
        setLastUpdated(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => {
      controller.abort();
      if (autoSaveTimerRef.current) {
        window.clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, [authLoading, ownerKey, problemId]);

  const persistNow = async (nextDraft: NoteDraftState) => {
    setSaving(true);
    setSaveError(null);
    window.localStorage.setItem(getNoteMirrorKey(ownerKey, problemId), JSON.stringify(nextDraft));
    try {
      const saved = await saveProblemNote(problemId, nextDraft);
      setLastUpdated(saved.updated_at);
      setHasStoredNote(true);
      setDirty(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to sync note to SQLite.');
    } finally {
      setSaving(false);
    }
  };

  const handleFieldChange = (field: keyof NoteDraftState, value: string) => {
    const next = { ...draft, [field]: value };
    setDraft(next);
    setDirty(true);
    window.localStorage.setItem(getNoteMirrorKey(ownerKey, problemId), JSON.stringify(next));

    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = window.setTimeout(() => {
      persistNow(next);
    }, 650);
  };

  const handleDelete = async () => {
    if (autoSaveTimerRef.current) {
      window.clearTimeout(autoSaveTimerRef.current);
    }
    try {
      await deleteProblemNote(problemId);
      window.localStorage.removeItem(getNoteMirrorKey(ownerKey, problemId));
      if (ownerKey === ANONYMOUS_OWNER_ID) {
        window.localStorage.removeItem(`fc_notes_${problemId}`);
      }
      setDraft(EMPTY_DRAFT);
      setLastUpdated(null);
      setHasStoredNote(false);
      setDirty(false);
      setSaveError(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Unable to delete note.');
    }
  };

  const combinedPreviewHtml = useMemo(() => {
    const sections: string[] = [];
    if (draft.approach.trim()) {
      sections.push(`<h3>Approach &amp; Intuition</h3>${markdownToHtml(draft.approach)}`);
    }
    if (draft.mistakes.trim()) {
      sections.push(`<h3>Mistakes &amp; Observations</h3>${markdownToHtml(draft.mistakes)}`);
    }
    if (draft.content_markdown.trim()) {
      sections.push(`<h3>Detailed Notes</h3>${markdownToHtml(draft.content_markdown)}`);
    }
    if (draft.code_snippet.trim()) {
      sections.push(
        `<h3>Key Snippet</h3><pre><code>${escapeHtml(draft.code_snippet)}</code></pre>`,
      );
    }
    return sections.join('\n');
  }, [draft]);

  if (loading) {
    return (
      <div className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
        Loading private notes for {problemId}...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5" data-testid="notes-editor">
      {/* Header & Mode Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] font-semibold">
              PERSONAL NOTES ({problemId})
            </span>
            <span
              className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[9px]"
              style={{
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-muted)',
              }}
              title="Stored locally in SQLite private tables; never exposed via public handle lookup."
            >
              <Lock size={9} />
              Local Private
            </span>
          </div>
          <span
            className="inline-flex items-center gap-1 font-mono text-[10px]"
            style={{ color: 'var(--fc-text-muted)' }}
          >
            <Clock size={10} />
            {saving
              ? 'Saving...'
              : dirty
                ? 'Unsaved edits (auto-saving)'
                : hasStoredNote
                  ? `Last edited ${formatLastEdited(lastUpdated)}`
                  : 'Empty note'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div
            className="inline-flex rounded-[7px] border p-0.5"
            style={{ borderColor: 'var(--fc-border)', backgroundColor: 'var(--fc-bg-editor)' }}
          >
            {(
              [
                { id: 'write', label: 'Write', icon: <Pencil size={10} /> },
                { id: 'split', label: 'Split', icon: <Code2 size={10} /> },
                { id: 'preview', label: 'Preview', icon: <Eye size={10} /> },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[5px] px-2 py-1 font-mono text-[10px]"
                style={{
                  backgroundColor: mode === tab.id ? 'var(--fc-accent-soft)' : 'transparent',
                  color: mode === tab.id ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
                }}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => persistNow(draft)}
            disabled={saving}
            aria-label="Save personal notes"
          >
            {dirty || saving ? <Save size={11} /> : <Check size={11} />}
            <span>{saving ? 'Saving' : 'Save'}</span>
          </Button>

          {(hasStoredNote || draft.content_markdown || draft.approach || draft.mistakes) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDelete}
              aria-label="Delete personal notes"
            >
              <Trash2 size={11} />
              <span>Delete</span>
            </Button>
          )}
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="rounded-[7px] border px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: 'rgba(239, 83, 80, 0.08)',
            borderColor: 'rgba(239, 83, 80, 0.35)',
            color: 'var(--fc-text-primary)',
          }}
        >
          {saveError}
        </div>
      )}

      {/* Complexity Quick Fields */}
      {mode !== 'preview' && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor="note-time-complexity"
              className="mb-1 block font-mono text-[10px] uppercase"
              style={{ color: 'var(--fc-text-muted)' }}
            >
              Time Complexity
            </label>
            <input
              id="note-time-complexity"
              type="text"
              value={draft.time_complexity}
              onChange={(e) => handleFieldChange('time_complexity', e.target.value)}
              placeholder="e.g. O(n log n)"
              className="fc-focus w-full rounded-[7px] border px-2.5 py-1.5 font-mono text-[12px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-editor)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
          </div>
          <div>
            <label
              htmlFor="note-space-complexity"
              className="mb-1 block font-mono text-[10px] uppercase"
              style={{ color: 'var(--fc-text-muted)' }}
            >
              Space Complexity
            </label>
            <input
              id="note-space-complexity"
              type="text"
              value={draft.space_complexity}
              onChange={(e) => handleFieldChange('space_complexity', e.target.value)}
              placeholder="e.g. O(n)"
              className="fc-focus w-full rounded-[7px] border px-2.5 py-1.5 font-mono text-[12px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-editor)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
          </div>
        </div>
      )}

      <div className={mode === 'split' ? 'grid grid-cols-1 gap-3 lg:grid-cols-2' : 'flex flex-col gap-3'}>
        {mode !== 'preview' && (
          <div className="flex flex-col gap-3">
            <div>
              <label
                htmlFor="note-approach"
                className="mb-1 block font-mono text-[10px] uppercase"
                style={{ color: 'var(--fc-text-muted)' }}
              >
                Approach &amp; Intuition
              </label>
              <textarea
                id="note-approach"
                rows={3}
                value={draft.approach}
                onChange={(e) => handleFieldChange('approach', e.target.value)}
                placeholder="Key observation, invariant, or greedy/DP transition (Markdown & $LaTeX$ supported)..."
                className="fc-focus w-full rounded-[8px] border p-2.5 font-mono text-[12px] leading-relaxed outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="note-mistakes"
                className="mb-1 block font-mono text-[10px] uppercase"
                style={{ color: 'var(--fc-text-muted)' }}
              >
                Mistakes &amp; Edge Cases
              </label>
              <textarea
                id="note-mistakes"
                rows={2}
                value={draft.mistakes}
                onChange={(e) => handleFieldChange('mistakes', e.target.value)}
                placeholder="WA traps, overflow bugs, off-by-one boundary cases..."
                className="fc-focus w-full rounded-[8px] border p-2.5 font-mono text-[12px] leading-relaxed outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="problem-notes"
                className="mb-1 block font-mono text-[10px] uppercase"
                style={{ color: 'var(--fc-text-muted)' }}
              >
                Markdown Notes &amp; Equations ($...$, $$...$$)
              </label>
              <textarea
                id="problem-notes"
                rows={5}
                value={draft.content_markdown}
                onChange={(e) => handleFieldChange('content_markdown', e.target.value)}
                placeholder="## Derivation&#10;- Let $dp[i]$ be the minimum cost...&#10;- Notice $\sum_{i=1}^n a_i \le 10^9$"
                className="fc-focus w-full rounded-[8px] border p-2.5 font-mono text-[12px] leading-relaxed outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
            </div>

            <div>
              <label
                htmlFor="note-code-snippet"
                className="mb-1 block font-mono text-[10px] uppercase"
                style={{ color: 'var(--fc-text-muted)' }}
              >
                Key Code Snippet
              </label>
              <textarea
                id="note-code-snippet"
                rows={4}
                value={draft.code_snippet}
                onChange={(e) => handleFieldChange('code_snippet', e.target.value)}
                placeholder="Reusable helper, comparator, or core loop..."
                className="fc-focus w-full rounded-[8px] border p-2.5 font-mono text-[12px] leading-relaxed outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
            </div>
          </div>
        )}

        {mode !== 'write' && (
          <div
            className="flex flex-col gap-3 rounded-[9px] border p-3.5"
            style={{
              backgroundColor: 'rgba(255, 255, 255, 0.02)',
              borderColor: 'var(--fc-border)',
            }}
            data-testid="notes-preview"
          >
            {(draft.time_complexity || draft.space_complexity) && (
              <div className="flex flex-wrap gap-2 font-mono text-[11px]">
                {draft.time_complexity && (
                  <span
                    className="rounded border px-2 py-0.5"
                    style={{
                      borderColor: 'var(--fc-accent-border)',
                      backgroundColor: 'var(--fc-accent-soft)',
                      color: 'var(--fc-accent-light)',
                    }}
                  >
                    Time: {draft.time_complexity}
                  </span>
                )}
                {draft.space_complexity && (
                  <span
                    className="rounded border px-2 py-0.5"
                    style={{
                      borderColor: 'var(--fc-border)',
                      color: 'var(--fc-text-secondary)',
                    }}
                  >
                    Space: {draft.space_complexity}
                  </span>
                )}
              </div>
            )}

            {combinedPreviewHtml ? (
              <StatementRenderer html={combinedPreviewHtml} />
            ) : (
              <p className="text-[12px]" style={{ color: 'var(--fc-text-muted)' }}>
                Write notes, Markdown formatting, LaTeX math, or a snippet to preview them here.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
