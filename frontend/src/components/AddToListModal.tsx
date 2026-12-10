import { Check, ListPlus, Plus, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import {
  addProblemToCustomList,
  createCustomList,
  getCustomLists,
  removeProblemFromCustomList,
} from '../api/client';
import { ApiStudyList } from '../types';
import { Button } from './ui/Button';

interface AddToListModalProps {
  problemId: string;
  problemName?: string;
  activeHandle?: string | null;
  onClose: () => void;
}

export function AddToListModal({
  problemId,
  problemName,
  activeHandle,
  onClose,
}: AddToListModalProps) {
  const [lists, setLists] = useState<ApiStudyList[]>([]);
  const [loading, setLoading] = useState(true);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    getCustomLists(activeHandle, controller.signal)
      .then((res) => setLists(res.items))
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load custom lists.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [activeHandle]);

  const toggleItem = async (list: ApiStudyList) => {
    const exists = list.problem_ids.includes(problemId);
    try {
      const updated = exists
        ? await removeProblemFromCustomList(list.id, problemId, activeHandle)
        : await addProblemToCustomList(list.id, problemId, '', activeHandle);
      setLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update list.');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || creating) return;
    setCreating(true);
    setError(null);
    try {
      const created = await createCustomList({ title: newTitle.trim() });
      const updated = await addProblemToCustomList(created.id, problemId, '', activeHandle);
      setLists((prev) => [updated, ...prev]);
      setNewTitle('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create list.');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`Add ${problemId} to study list`}
    >
      <div
        className="w-full max-w-md rounded-[12px] border p-5 shadow-2xl"
        style={{
          backgroundColor: 'var(--fc-bg-panel)',
          borderColor: 'var(--fc-border-strong)',
        }}
      >
        <div className="mb-3 flex items-start justify-between gap-2">
          <div>
            <span
              className="inline-flex items-center gap-1 font-mono text-[10px] uppercase"
              style={{ color: 'var(--fc-accent-light)' }}
            >
              <ListPlus size={12} />
              Custom Practice List
            </span>
            <h2 className="font-display mt-0.5 text-[16px] font-semibold">
              {problemId} {problemName ? `· ${problemName}` : ''}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close list dialog"
            className="fc-focus cursor-pointer rounded p-1 hover:bg-white/5"
            style={{ color: 'var(--fc-text-muted)' }}
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <p className="mb-2 text-[11px]" style={{ color: 'var(--fc-danger)' }}>
            {error}
          </p>
        )}

        <div className="max-h-56 space-y-1.5 overflow-y-auto">
          {loading ? (
            <p className="py-3 font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              Loading custom lists...
            </p>
          ) : lists.length === 0 ? (
            <p className="py-3 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
              You haven&apos;t created any custom DSA lists yet. Create one below.
            </p>
          ) : (
            lists.map((list) => {
              const inList = list.problem_ids.includes(problemId);
              return (
                <button
                  key={list.id}
                  type="button"
                  onClick={() => toggleItem(list)}
                  className="fc-focus flex w-full cursor-pointer items-center justify-between rounded-[8px] border px-3 py-2 text-left text-[12px] transition-colors hover:border-[var(--fc-border-amber)]"
                  style={{
                    borderColor: inList ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                    backgroundColor: inList ? 'var(--fc-accent-soft)' : 'var(--fc-bg-editor)',
                  }}
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium">{list.title}</p>
                    <p className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                      {list.item_count} problems
                    </p>
                  </div>
                  {inList && <Check size={14} style={{ color: 'var(--fc-accent)' }} />}
                </button>
              );
            })
          )}
        </div>

        <form
          onSubmit={handleCreate}
          className="mt-4 flex gap-2 border-t pt-3.5"
          style={{ borderColor: 'var(--fc-border)' }}
        >
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New custom list title..."
            aria-label="New custom list title"
            className="fc-focus min-w-0 flex-1 rounded-[7px] border px-3 py-1.5 text-[12px] outline-none"
            style={{
              backgroundColor: 'var(--fc-bg-editor)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-primary)',
            }}
          />
          <Button type="submit" variant="primary" size="sm" disabled={!newTitle.trim()} loading={creating}>
            <Plus size={12} />
            <span>Create &amp; Add</span>
          </Button>
        </form>
      </div>
    </div>
  );
}
