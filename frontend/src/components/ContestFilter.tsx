import { ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getContests } from '../api/client';
import { ApiContest } from '../types';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

interface ContestFilterProps {
  selectedContestId: number | null;
  onSelect: (contest: ApiContest | null) => void;
}

export function ContestFilter({ selectedContestId, onSelect }: ContestFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 240);
  const [contests, setContests] = useState<ApiContest[]>([]);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  useEffect(() => {
    if (!open && selectedContestId === null) return;
    const controller = new AbortController();
    setLoading(true);
    getContests(
      { search: open ? debouncedQuery : selectedContestId ? String(selectedContestId) : '', limit: 25 },
      controller.signal,
    )
      .then((res) => {
        setContests(res.items);
        if (selectedContestId !== null) {
          const found = res.items.find((c) => c.id === selectedContestId);
          if (found) setSelectedName(found.name);
        }
      })
      .catch(() => {
        // Parent handles main API error state
      })
      .finally(() => setLoading(false));

    return () => controller.abort();
  }, [open, debouncedQuery, selectedContestId]);

  useEffect(() => {
    if (selectedContestId === null) {
      setSelectedName(null);
    }
  }, [selectedContestId]);

  const buttonLabel =
    selectedContestId !== null
      ? selectedName
        ? `#${selectedContestId} · ${selectedName.slice(0, 22)}${selectedName.length > 22 ? '…' : ''}`
        : `Contest #${selectedContestId}`
      : 'All Contests';

  return (
    <div ref={containerRef} className="relative inline-block">
      <div className="inline-flex items-center">
        <button
          type="button"
          aria-label="Filter by contest"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="fc-focus inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] border px-2.5 py-1.5 text-[11px] font-medium transition-colors duration-150 hover:border-[var(--fc-border-amber)]"
          style={{
            backgroundColor:
              selectedContestId !== null ? 'var(--fc-accent-soft)' : 'rgba(255, 255, 255, 0.03)',
            borderColor:
              selectedContestId !== null || open ? 'var(--fc-border-amber)' : 'var(--fc-border)',
            color:
              selectedContestId !== null ? 'var(--fc-accent-light)' : 'var(--fc-text-primary)',
          }}
        >
          <span style={{ color: 'var(--fc-text-muted)' }}>Contest:</span>
          <span className="max-w-[170px] truncate">{buttonLabel}</span>
          <ChevronDown
            size={12}
            className={`transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            style={{ color: 'var(--fc-text-muted)' }}
            aria-hidden="true"
          />
        </button>
        {selectedContestId !== null && (
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label="Clear contest filter"
            className="fc-focus ml-1 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border text-[11px] hover:border-[var(--fc-border-amber)]"
            style={{
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-muted)',
            }}
          >
            <X size={11} />
          </button>
        )}
      </div>

      {open && (
        <div
          className="absolute left-0 z-50 mt-1.5 w-[290px] overflow-hidden rounded-[10px] border p-2 shadow-xl backdrop-blur-xl"
          style={{
            backgroundColor: 'var(--fc-bg-surface-solid)',
            borderColor: 'var(--fc-border-strong)',
            boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
          }}
        >
          <div
            className="mb-1.5 flex items-center gap-2 rounded-[6px] border px-2.5 py-1.5"
            style={{
              backgroundColor: 'rgba(255,255,255,0.03)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <Search size={12} style={{ color: 'var(--fc-text-muted)' }} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search contest ID or name..."
              aria-label="Search contests"
              className="w-full bg-transparent text-[11px] outline-none"
              style={{ color: 'var(--fc-text-primary)' }}
            />
          </div>

          <ul className="max-h-56 overflow-y-auto" role="listbox" aria-label="Contests">
            <li>
              <button
                type="button"
                onClick={() => {
                  onSelect(null);
                  setOpen(false);
                }}
                className="flex w-full cursor-pointer items-center justify-between rounded-[6px] px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--fc-bg-hover)]"
                style={{
                  color: selectedContestId === null ? 'var(--fc-accent)' : 'var(--fc-text-secondary)',
                }}
              >
                <span>All Contests</span>
              </button>
            </li>
            {loading ? (
              <li className="px-2.5 py-3 text-center font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                Loading contests...
              </li>
            ) : contests.length === 0 ? (
              <li className="px-2.5 py-3 text-center text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                No matching contests.
              </li>
            ) : (
              contests.map((c) => {
                const active = c.id === selectedContestId;
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedName(c.name);
                        onSelect(c);
                        setOpen(false);
                      }}
                      className="flex w-full cursor-pointer items-start justify-between gap-2 rounded-[6px] px-2.5 py-1.5 text-left text-[11px] hover:bg-[var(--fc-bg-hover)]"
                      style={{
                        backgroundColor: active ? 'var(--fc-accent-soft)' : 'transparent',
                        color: active ? 'var(--fc-accent)' : 'var(--fc-text-primary)',
                      }}
                    >
                      <span className="line-clamp-1">{c.name}</span>
                      <span className="shrink-0 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                        #{c.id}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
