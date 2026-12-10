import {
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  completeRevision,
  deleteRevision,
  getRevisions,
  upsertRevision,
} from '../../api/client';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { ApiRevisionsResponse, RevisionReason } from '../../types';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/ui/Button';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TopicPill } from '../../components/ui/TopicPill';

const REASON_LABELS: Record<RevisionReason, string> = {
  solved_with_hints: 'Solved with hints',
  solved_independently: 'Solved independently',
  important: 'Important pattern',
  difficult: 'Difficult',
  retry_needed: 'Needs another attempt',
};

function addDaysIso(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function buildMonthGrid(year: number, monthIndex: number): (string | null)[] {
  const firstDay = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: firstDay }, () => null);
  for (let day = 1; day <= daysInMonth; day += 1) {
    const mm = String(monthIndex + 1).padStart(2, '0');
    const dd = String(day).padStart(2, '0');
    cells.push(`${year}-${mm}-${dd}`);
  }
  return cells;
}

export function RevisionPage() {
  const { activeHandle } = useActiveHandle();
  const [data, setData] = useState<ApiRevisionsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reasonFilter, setReasonFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'completed'>('pending');
  const [selectedDate, setSelectedDate] = useState<string>('');

  // Quick-add form
  const [newProblemId, setNewProblemId] = useState('');
  const [newReason, setNewReason] = useState<RevisionReason>('solved_with_hints');
  const [newDate, setNewDate] = useState(addDaysIso(3));
  const [newNotes, setNewNotes] = useState('');
  const [adding, setAdding] = useState(false);

  // Month cursor for calendar
  const now = new Date();
  const [calYear, setCalYear] = useState(now.getUTCFullYear());
  const [calMonth, setCalMonth] = useState(now.getUTCMonth());

  const loadRevisions = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setError(null);
      try {
        const res = await getRevisions(
          {
            reason: reasonFilter,
            status: statusFilter,
            date_filter: selectedDate || undefined,
            handle: activeHandle,
          },
          signal,
        );
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load revision queue.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [reasonFilter, statusFilter, selectedDate, activeHandle],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRevisions(controller.signal);
    return () => controller.abort();
  }, [loadRevisions]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedId = newProblemId.trim().toUpperCase();
    if (!cleanedId || adding) return;
    setAdding(true);
    try {
      await upsertRevision(cleanedId, {
        reason: newReason,
        next_revision_date: newDate || null,
        completed: false,
        notes: newNotes.trim(),
      });
      setNewProblemId('');
      setNewNotes('');
      await loadRevisions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add revision item.');
    } finally {
      setAdding(false);
    }
  };

  const handleComplete = async (problemId: string, daysAhead: number | null) => {
    await completeRevision(problemId, {
      next_revision_date: daysAhead ? addDaysIso(daysAhead) : null,
      mark_completed: daysAhead === null,
    });
    await loadRevisions();
  };

  const handleRemove = async (problemId: string) => {
    await deleteRevision(problemId);
    await loadRevisions();
  };

  const monthCells = useMemo(() => buildMonthGrid(calYear, calMonth), [calYear, calMonth]);
  const monthLabel = new Date(Date.UTC(calYear, calMonth, 1)).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const todayIso = new Date().toISOString().slice(0, 10);

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col gap-5 px-4 pt-5 pb-10 sm:px-6 lg:px-[42px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            SPACED REPETITION &amp; REVIEW
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Revision Queue &amp; Calendar
          </h1>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
            Revisit problems solved with hints, tough patterns, and unfinished retries on your own
            schedule.
          </p>
        </div>

        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px]"
          style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-muted)' }}
        >
          <Lock size={10} />
          Local Private Queue
        </span>
      </div>

      {/* KPI Strip */}
      {data && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'TOTAL QUEUED', value: data.summary.total },
            { label: 'PENDING REVIEW', value: data.summary.pending },
            { label: 'DUE TODAY / OVERDUE', value: data.summary.due_today_or_overdue, accent: true },
            { label: 'COMPLETED CYCLES', value: data.summary.completed },
          ].map((stat) => (
            <SurfaceCard key={stat.label} className="px-4 py-3.5">
              <div
                className="font-display text-[26px] font-bold tracking-[-0.04em]"
                style={{ color: stat.accent ? 'var(--fc-accent)' : 'var(--fc-text-primary)' }}
              >
                {stat.value}
              </div>
              <div className="mt-1 font-mono text-[9.5px] tracking-[1.2px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                {stat.label}
              </div>
            </SurfaceCard>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left Column: Revision Calendar + Quick Schedule Form */}
        <div className="flex flex-col gap-4 lg:col-span-4">
          <SurfaceCard interactive={false} className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase" style={{ color: 'var(--fc-accent-light)' }}>
                <CalendarIcon size={12} />
                Revision Calendar
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => {
                    if (calMonth === 0) {
                      setCalYear((y) => y - 1);
                      setCalMonth(11);
                    } else {
                      setCalMonth((m) => m - 1);
                    }
                  }}
                  className="fc-focus cursor-pointer rounded p-1 hover:bg-white/5"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="min-w-[110px] text-center font-mono text-[11px]">{monthLabel}</span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => {
                    if (calMonth === 11) {
                      setCalYear((y) => y + 1);
                      setCalMonth(0);
                    } else {
                      setCalMonth((m) => m + 1);
                    }
                  }}
                  className="fc-focus cursor-pointer rounded p-1 hover:bg-white/5"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-mono text-[9px]" style={{ color: 'var(--fc-text-muted)' }}>
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
                <div key={d} className="py-1">
                  {d}
                </div>
              ))}
              {monthCells.map((iso, idx) => {
                if (!iso) return <div key={`empty-${idx}`} />;
                const count = data?.calendar_counts[iso] ?? 0;
                const active = selectedDate === iso;
                const isToday = iso === todayIso;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => setSelectedDate((prev) => (prev === iso ? '' : iso))}
                    className="fc-focus relative flex h-8 cursor-pointer flex-col items-center justify-center rounded-[6px] border text-[11px] transition-colors"
                    style={{
                      borderColor: active
                        ? 'var(--fc-accent)'
                        : isToday
                          ? 'var(--fc-border-amber)'
                          : 'var(--fc-border)',
                      backgroundColor: active
                        ? 'var(--fc-accent-soft)'
                        : count > 0
                          ? 'rgba(255, 154, 54, 0.08)'
                          : 'transparent',
                      color: active ? 'var(--fc-accent-light)' : 'var(--fc-text-primary)',
                    }}
                    title={count > 0 ? `${count} scheduled on ${iso}` : iso}
                  >
                    <span>{Number(iso.slice(8))}</span>
                    {count > 0 && (
                      <span
                        className="h-1 w-1 rounded-full"
                        style={{ backgroundColor: 'var(--fc-accent)' }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {selectedDate && (
              <div className="mt-2.5 flex items-center justify-between text-[11px]">
                <span className="font-mono" style={{ color: 'var(--fc-accent-light)' }}>
                  Filtering date: {selectedDate}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  className="cursor-pointer underline"
                  style={{ color: 'var(--fc-text-secondary)' }}
                >
                  Clear date
                </button>
              </div>
            )}
          </SurfaceCard>

          <SurfaceCard interactive={false} className="p-4">
            <h2 className="font-display mb-2.5 text-[15px] font-semibold">
              Schedule Problem for Revision
            </h2>
            <form onSubmit={handleAdd} className="flex flex-col gap-2.5">
              <input
                type="text"
                value={newProblemId}
                onChange={(e) => setNewProblemId(e.target.value)}
                placeholder="Problem ID (e.g. 1850E, 4A)"
                aria-label="Revision problem ID"
                className="fc-focus rounded-[7px] border px-3 py-1.5 font-mono text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
              <select
                value={newReason}
                onChange={(e) => setNewReason(e.target.value as RevisionReason)}
                aria-label="Revision category"
                className="fc-focus rounded-[7px] border px-2.5 py-1.5 text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              >
                {(Object.entries(REASON_LABELS) as [RevisionReason, string][]).map(([val, lbl]) => (
                  <option key={val} value={val}>
                    {lbl}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                aria-label="Schedule revision date"
                className="fc-focus rounded-[7px] border px-2.5 py-1.5 font-mono text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
              <input
                type="text"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
                placeholder="Key takeaway or what to re-verify..."
                aria-label="Revision reminder notes"
                className="fc-focus rounded-[7px] border px-3 py-1.5 text-[12px] outline-none"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                  color: 'var(--fc-text-primary)',
                }}
              />
              <Button type="submit" variant="primary" size="sm" disabled={!newProblemId.trim()} loading={adding}>
                <Plus size={12} />
                <span>Add to Revision Queue</span>
              </Button>
            </form>
          </SurfaceCard>
        </div>

        {/* Right Column: Queue List */}
        <div className="flex flex-col gap-3 lg:col-span-8">
          <SurfaceCard interactive={false} className="p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['pending', 'completed', 'all'] as const).map((st) => (
                  <TopicPill
                    key={st}
                    label={st === 'pending' ? 'Pending' : st === 'completed' ? 'Completed' : 'All'}
                    active={statusFilter === st}
                    onClick={() => setStatusFilter(st)}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <TopicPill
                  label="All Reasons"
                  active={reasonFilter === 'all'}
                  onClick={() => setReasonFilter('all')}
                />
                {(Object.entries(REASON_LABELS) as [RevisionReason, string][]).map(([val, lbl]) => (
                  <TopicPill
                    key={val}
                    label={lbl}
                    active={reasonFilter === val}
                    onClick={() => setReasonFilter((prev) => (prev === val ? 'all' : val))}
                  />
                ))}
              </div>
            </div>
          </SurfaceCard>

          {error && (
            <div
              role="alert"
              className="rounded-[9px] border px-4 py-2.5 text-[12px]"
              style={{
                backgroundColor: 'rgba(239, 83, 80, 0.08)',
                borderColor: 'rgba(239, 83, 80, 0.35)',
              }}
            >
              {error}
            </div>
          )}

          {loading ? (
            <SurfaceCard interactive={false} className="p-5">
              <LoadingSkeleton rows={4} />
            </SurfaceCard>
          ) : !data || data.items.length === 0 ? (
            <SurfaceCard interactive={false} className="p-6">
              <EmptyState
                icon={<RotateCcw size={22} />}
                title="No revision items matching this view"
                description="Flag problems inside the Coding Workspace or add a problem ID on the left to schedule spaced review."
              />
            </SurfaceCard>
          ) : (
            <div className="flex flex-col gap-2.5">
              {data.items.map((item) => (
                <SurfaceCard key={item.problem_id} as="article" className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                          {item.problem_id}
                        </span>
                        <RatingBadge rating={item.rating} />
                        {item.user_status !== null && <StatusBadge status={item.user_status} />}
                        <span
                          className="rounded border px-2 py-0.5 font-mono text-[10px]"
                          style={{
                            borderColor: 'var(--fc-accent-border)',
                            backgroundColor: 'var(--fc-accent-soft)',
                            color: 'var(--fc-accent-light)',
                          }}
                        >
                          {REASON_LABELS[item.reason]}
                        </span>
                        {item.is_overdue && (
                          <span
                            className="rounded border px-1.5 py-0.5 font-mono text-[9.5px]"
                            style={{
                              borderColor: 'rgba(239, 83, 80, 0.4)',
                              color: 'var(--fc-danger)',
                            }}
                          >
                            Overdue ({item.next_revision_date})
                          </span>
                        )}
                        {item.is_due_today && (
                          <span
                            className="rounded border px-1.5 py-0.5 font-mono text-[9.5px]"
                            style={{
                              borderColor: 'var(--fc-accent)',
                              color: 'var(--fc-accent)',
                            }}
                          >
                            Due Today
                          </span>
                        )}
                      </div>

                      <Link
                        to={`/workspace/${item.problem_id}`}
                        className="font-display fc-focus mt-1.5 block text-[16px] font-semibold hover:text-[var(--fc-accent)]"
                      >
                        {item.name}
                      </Link>

                      {item.notes && (
                        <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                          {item.notes}
                        </p>
                      )}

                      <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                        <span className="inline-flex items-center gap-1">
                          <Clock size={10} />
                          Next: {item.next_revision_date ?? 'Unscheduled'}
                        </span>
                        <span>Reviews done: {item.revision_count}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {!item.completed && (
                        <>
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleComplete(item.problem_id, null)}
                          >
                            <CheckCircle2 size={12} />
                            <span>Mark Done</span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleComplete(item.problem_id, 3)}
                            title="Log review and schedule next pass in +3 days"
                          >
                            <span>Review +3d</span>
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete revision ${item.problem_id}`}
                        onClick={() => handleRemove(item.problem_id)}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
