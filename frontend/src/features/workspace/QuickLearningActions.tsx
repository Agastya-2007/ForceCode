import { Check, ListPlus, Plus, RotateCcw, X } from 'lucide-react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  addProblemToCustomList,
  createCustomList,
  deleteRevision,
  getCustomLists,
  getRevisions,
  removeProblemFromCustomList,
  upsertRevision,
} from '../../api/client';
import { ApiRevisionItem, ApiStudyList, RevisionReason } from '../../types';
import { Button } from '../../components/ui/Button';

interface QuickLearningActionsProps {
  problemId: string;
  activeHandle?: string | null;
}

const REASON_OPTIONS: { value: RevisionReason; label: string }[] = [
  { value: 'solved_with_hints', label: 'Solved with hints' },
  { value: 'solved_independently', label: 'Solved independently' },
  { value: 'important', label: 'Important pattern' },
  { value: 'difficult', label: 'Difficult problem' },
  { value: 'retry_needed', label: 'Requires another attempt' },
];

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

export function QuickLearningActions({ problemId, activeHandle }: QuickLearningActionsProps) {
  const [openMenu, setOpenMenu] = useState<'lists' | 'revision' | null>(null);
  const [lists, setLists] = useState<ApiStudyList[]>([]);
  const [newListTitle, setNewListTitle] = useState('');
  const [creatingList, setCreatingList] = useState(false);

  const [revisionItem, setRevisionItem] = useState<ApiRevisionItem | null>(null);
  const [revReason, setRevReason] = useState<RevisionReason>('important');
  const [revDate, setRevDate] = useState<string>('');
  const [revNotes, setRevNotes] = useState<string>('');
  const [savingRev, setSavingRev] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getRevisions({ handle: activeHandle }, controller.signal)
      .then((res) => {
        const match = res.items.find((r) => r.problem_id === problemId) ?? null;
        setRevisionItem(match);
        if (match) {
          setRevReason(match.reason);
          setRevDate(match.next_revision_date ?? '');
          setRevNotes(match.notes ?? '');
        } else {
          setRevReason('important');
          setRevDate('');
          setRevNotes('');
        }
      })
      .catch(() => {});

    return () => controller.abort();
  }, [problemId, activeHandle]);

  useEffect(() => {
    if (openMenu !== 'lists') return;
    getCustomLists(activeHandle)
      .then((res) => setLists(res.items))
      .catch(() => {});
  }, [openMenu, activeHandle]);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const handleToggleInList = async (list: ApiStudyList) => {
    const exists = list.problem_ids.includes(problemId);
    try {
      const updated = exists
        ? await removeProblemFromCustomList(list.id, problemId, activeHandle)
        : await addProblemToCustomList(list.id, problemId, '', activeHandle);
      setLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    } catch {
      // ignore transient error
    }
  };

  const handleCreateAndAdd = async (e: FormEvent) => {
    e.preventDefault();
    if (!newListTitle.trim() || creatingList) return;
    setCreatingList(true);
    try {
      const created = await createCustomList({ title: newListTitle.trim() });
      const updated = await addProblemToCustomList(created.id, problemId, '', activeHandle);
      setLists((prev) => [updated, ...prev]);
      setNewListTitle('');
    } finally {
      setCreatingList(false);
    }
  };

  const handleSaveRevision = async (e: FormEvent) => {
    e.preventDefault();
    if (savingRev) return;
    setSavingRev(true);
    try {
      const saved = await upsertRevision(problemId, {
        reason: revReason,
        next_revision_date: revDate.trim() || null,
        completed: false,
        notes: revNotes.trim(),
      });
      setRevisionItem(saved);
      setOpenMenu(null);
    } finally {
      setSavingRev(false);
    }
  };

  const handleRemoveRevision = async () => {
    await deleteRevision(problemId);
    setRevisionItem(null);
    setOpenMenu(null);
  };

  return (
    <div ref={rootRef} className="relative flex items-center gap-1.5">
      {/* Add to Custom List Trigger */}
      <button
        type="button"
        onClick={() => setOpenMenu((m) => (m === 'lists' ? null : 'lists'))}
        aria-label="Add to custom list"
        aria-expanded={openMenu === 'lists'}
        className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors hover:border-[var(--fc-border-amber)]"
        style={{
          borderColor: openMenu === 'lists' ? 'var(--fc-accent-border)' : 'var(--fc-border)',
          backgroundColor: openMenu === 'lists' ? 'var(--fc-accent-soft)' : 'transparent',
          color: openMenu === 'lists' ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
        }}
      >
        <ListPlus size={11} />
        <span className="hidden sm:inline">Lists</span>
      </button>

      {/* Flag for Revision Trigger */}
      <button
        type="button"
        onClick={() => setOpenMenu((m) => (m === 'revision' ? null : 'revision'))}
        aria-label="Flag for revision"
        aria-expanded={openMenu === 'revision'}
        className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded border px-2 py-0.5 text-[11px] transition-colors hover:border-[var(--fc-border-amber)]"
        style={{
          borderColor: revisionItem ? 'var(--fc-accent-border)' : 'var(--fc-border)',
          backgroundColor: revisionItem ? 'var(--fc-accent-soft)' : 'transparent',
          color: revisionItem ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
        }}
      >
        <RotateCcw size={11} />
        <span className="hidden sm:inline">{revisionItem ? 'In Revision' : 'Revise'}</span>
      </button>

      {/* Add to List Popover */}
      {openMenu === 'lists' && (
        <div
          className="absolute top-full right-0 z-50 mt-2 w-72 rounded-[10px] border p-3 shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--fc-bg-panel)',
            borderColor: 'var(--fc-border-strong)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase" style={{ color: 'var(--fc-accent-light)' }}>
              Add {problemId} to Custom List
            </span>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              className="cursor-pointer p-0.5"
              style={{ color: 'var(--fc-text-muted)' }}
              aria-label="Close list menu"
            >
              <X size={13} />
            </button>
          </div>

          <div className="max-h-44 space-y-1 overflow-y-auto">
            {lists.length === 0 ? (
              <p className="py-2 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                No custom lists yet. Create one below.
              </p>
            ) : (
              lists.map((list) => {
                const inList = list.problem_ids.includes(problemId);
                return (
                  <button
                    key={list.id}
                    type="button"
                    onClick={() => handleToggleInList(list)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-[6px] border px-2.5 py-1.5 text-left text-[11.5px] transition-colors hover:border-[var(--fc-border-amber)]"
                    style={{
                      borderColor: inList ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                      backgroundColor: inList ? 'var(--fc-accent-soft)' : 'transparent',
                    }}
                  >
                    <span className="truncate">{list.title}</span>
                    {inList && <Check size={12} style={{ color: 'var(--fc-accent)' }} />}
                  </button>
                );
              })
            )}
          </div>

          <form onSubmit={handleCreateAndAdd} className="mt-2.5 flex gap-1.5 border-t pt-2.5" style={{ borderColor: 'var(--fc-border)' }}>
            <input
              type="text"
              value={newListTitle}
              onChange={(e) => setNewListTitle(e.target.value)}
              placeholder="New list name..."
              className="min-w-0 flex-1 rounded-[6px] border px-2 py-1 text-[11px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-editor)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
            <Button type="submit" size="sm" variant="primary" disabled={!newListTitle.trim()} loading={creatingList}>
              <Plus size={11} />
              <span>Add</span>
            </Button>
          </form>
        </div>
      )}

      {/* Flag for Revision Popover */}
      {openMenu === 'revision' && (
        <form
          onSubmit={handleSaveRevision}
          className="absolute top-full right-0 z-50 mt-2 w-80 rounded-[10px] border p-3.5 shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'var(--fc-bg-panel)',
            borderColor: 'var(--fc-border-strong)',
          }}
        >
          <div className="mb-2.5 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase" style={{ color: 'var(--fc-accent-light)' }}>
              Revision Queue ({problemId})
            </span>
            <button
              type="button"
              onClick={() => setOpenMenu(null)}
              className="cursor-pointer p-0.5"
              style={{ color: 'var(--fc-text-muted)' }}
              aria-label="Close revision menu"
            >
              <X size={13} />
            </button>
          </div>

          <label className="mb-1 block font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
            Tag / Outcome
          </label>
          <select
            value={revReason}
            onChange={(e) => setRevReason(e.target.value as RevisionReason)}
            aria-label="Revision reason"
            className="mb-2.5 w-full rounded-[6px] border px-2 py-1.5 text-[11.5px] outline-none"
            style={{
              backgroundColor: 'var(--fc-bg-editor)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-primary)',
            }}
          >
            {REASON_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <div className="mb-2.5">
            <div className="mb-1 flex items-center justify-between">
              <label htmlFor="ws-rev-date" className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                Next Revision Date
              </label>
              <div className="flex gap-1 font-mono text-[9px]">
                {[1, 3, 7].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setRevDate(addDaysIso(d))}
                    className="cursor-pointer rounded border px-1.5 py-0.5 hover:border-[var(--fc-border-amber)]"
                    style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-secondary)' }}
                  >
                    +{d}d
                  </button>
                ))}
              </div>
            </div>
            <input
              id="ws-rev-date"
              type="date"
              value={revDate}
              onChange={(e) => setRevDate(e.target.value)}
              className="w-full rounded-[6px] border px-2 py-1 font-mono text-[11px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-editor)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
          </div>

          <input
            type="text"
            value={revNotes}
            onChange={(e) => setRevNotes(e.target.value)}
            placeholder="Quick reminder (e.g. re-derive transition)..."
            className="mb-3 w-full rounded-[6px] border px-2.5 py-1.5 text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--fc-bg-editor)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-primary)',
            }}
          />

          <div className="flex items-center justify-between gap-2">
            {revisionItem ? (
              <Button type="button" variant="ghost" size="sm" onClick={handleRemoveRevision}>
                Remove
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" variant="primary" size="sm" loading={savingRev}>
              Save Revision
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
