import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Clock,
  Edit3,
  FolderPlus,
  Layers,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  addProblemToCustomList,
  createCustomList,
  deleteCustomList,
  getCuratedStudyPlans,
  getCustomLists,
  removeProblemFromCustomList,
  reorderCustomList,
  updateCustomList,
} from '../../api/client';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { ApiCuratedPlan, ApiStudyList } from '../../types';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/ui/Button';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TopicPill } from '../../components/ui/TopicPill';

export function StudyPlansPage() {
  const { activeHandle } = useActiveHandle();
  const [sectionTab, setSectionTab] = useState<'curated' | 'custom'>('curated');

  // Curated Study Plans
  const [curatedPlans, setCuratedPlans] = useState<ApiCuratedPlan[]>([]);
  const [curatedLoading, setCuratedLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [activePlan, setActivePlan] = useState<ApiCuratedPlan | null>(null);

  // Custom Practice Lists
  const [customLists, setCustomLists] = useState<ApiStudyList[]>([]);
  const [listsLoading, setListsLoading] = useState(true);
  const [selectedListId, setSelectedListId] = useState<string | null>(null);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [savingList, setSavingList] = useState(false);
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [addProblemInput, setAddProblemInput] = useState('');
  const [listError, setListError] = useState<string | null>(null);

  const fetchPlansAndLists = useCallback(
    async (signal?: AbortSignal) => {
      setCuratedLoading(true);
      setListsLoading(true);
      try {
        const [plansRes, listsRes] = await Promise.all([
          getCuratedStudyPlans(activeHandle, signal),
          getCustomLists(activeHandle, signal),
        ]);
        setCuratedPlans(plansRes.items);
        setCustomLists(listsRes.items);
        setSelectedListId((prev) =>
          prev && listsRes.items.some((l) => l.id === prev)
            ? prev
            : (listsRes.items[0]?.id ?? null),
        );
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setListError(err instanceof Error ? err.message : 'Unable to load study plans.');
      } finally {
        if (!signal?.aborted) {
          setCuratedLoading(false);
          setListsLoading(false);
        }
      }
    },
    [activeHandle],
  );

  useEffect(() => {
    const controller = new AbortController();
    fetchPlansAndLists(controller.signal);
    return () => controller.abort();
  }, [fetchPlansAndLists]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    curatedPlans.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [curatedPlans]);

  const visiblePlans = useMemo(
    () =>
      selectedCategory === 'All'
        ? curatedPlans
        : curatedPlans.filter((p) => p.category === selectedCategory),
    [curatedPlans, selectedCategory],
  );

  const selectedList = useMemo(
    () => customLists.find((l) => l.id === selectedListId) ?? null,
    [customLists, selectedListId],
  );

  const handleCreateList = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || savingList) return;
    setSavingList(true);
    setListError(null);
    try {
      const created = await createCustomList({
        title: newTitle.trim(),
        description: newDescription.trim(),
      });
      setCustomLists((prev) => [created, ...prev]);
      setSelectedListId(created.id);
      setNewTitle('');
      setNewDescription('');
      setShowCreateDialog(false);
      setSectionTab('custom');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Failed to create list.');
    } finally {
      setSavingList(false);
    }
  };

  const handleRenameSubmit = async (e: FormEvent, listId: string) => {
    e.preventDefault();
    if (!editTitle.trim()) return;
    const updated = await updateCustomList(listId, {
      title: editTitle.trim(),
      description: editDesc.trim(),
    });
    setCustomLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    setEditingListId(null);
  };

  const handleDeleteList = async (listId: string) => {
    await deleteCustomList(listId);
    setCustomLists((prev) => {
      const next = prev.filter((l) => l.id !== listId);
      setSelectedListId(next[0]?.id ?? null);
      return next;
    });
  };

  const handleAddProblem = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedList || !addProblemInput.trim()) return;
    const pid = addProblemInput.trim().toUpperCase();
    try {
      const updated = await addProblemToCustomList(selectedList.id, pid, '', activeHandle);
      setCustomLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
      setAddProblemInput('');
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to add problem.');
    }
  };

  const handleRemoveProblem = async (listId: string, problemId: string) => {
    const updated = await removeProblemFromCustomList(listId, problemId, activeHandle);
    setCustomLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  };

  const handleMoveItem = async (list: ApiStudyList, index: number, direction: -1 | 1) => {
    const ids = [...list.problem_ids];
    const swapIdx = index + direction;
    if (swapIdx < 0 || swapIdx >= ids.length) return;
    [ids[index], ids[swapIdx]] = [ids[swapIdx], ids[index]];
    const updated = await reorderCustomList(list.id, ids, activeHandle);
    setCustomLists((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  };

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col gap-5 px-4 pt-5 pb-10 sm:px-6 lg:px-[42px]">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            STRUCTURED LADDERS &amp; PERSONAL SHEETS
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Curated Study Plans &amp; DSA Sheets
          </h1>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
            {curatedPlans.length} pedagogical Codeforces ladders backed by verified SQLite
            problem metadata, alongside your private custom practice sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-[8px] border p-0.5"
            style={{ borderColor: 'var(--fc-border)', backgroundColor: 'var(--fc-bg-panel)' }}
          >
            <button
              type="button"
              onClick={() => setSectionTab('curated')}
              className="fc-focus cursor-pointer rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors"
              style={{
                backgroundColor: sectionTab === 'curated' ? 'var(--fc-accent-soft)' : 'transparent',
                color: sectionTab === 'curated' ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
              }}
            >
              Curated Plans ({curatedPlans.length})
            </button>
            <button
              type="button"
              onClick={() => setSectionTab('custom')}
              className="fc-focus cursor-pointer rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors"
              style={{
                backgroundColor: sectionTab === 'custom' ? 'var(--fc-accent-soft)' : 'transparent',
                color: sectionTab === 'custom' ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
              }}
            >
              My Custom Lists ({customLists.length})
            </button>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setShowCreateDialog(true)}
            aria-label="Create custom list"
          >
            <FolderPlus size={13} />
            <span>New Custom List</span>
          </Button>
        </div>
      </div>

      {listError && (
        <div
          role="alert"
          className="rounded-[9px] border px-4 py-2.5 text-[12px]"
          style={{
            backgroundColor: 'rgba(239, 83, 80, 0.08)',
            borderColor: 'rgba(239, 83, 80, 0.35)',
          }}
        >
          {listError}
        </div>
      )}

      {/* TAB 1: CURATED PLANS */}
      {sectionTab === 'curated' && (
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => (
              <TopicPill
                key={cat}
                label={cat}
                active={selectedCategory === cat}
                onClick={() => setSelectedCategory(cat)}
              />
            ))}
          </div>

          {curatedLoading ? (
            <SurfaceCard interactive={false} className="p-5">
              <LoadingSkeleton rows={6} />
            </SurfaceCard>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {visiblePlans.map((plan) => (
                <SurfaceCard key={plan.id} as="article" className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] border"
                          style={{
                            backgroundColor: 'var(--fc-accent-soft)',
                            borderColor: 'var(--fc-accent-border)',
                            color: 'var(--fc-accent)',
                          }}
                        >
                          <BookOpen size={15} aria-hidden="true" />
                        </span>
                        <div>
                          <span className="font-mono text-[9.5px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                            {plan.category}
                          </span>
                          <h2 className="font-display text-[16px] font-semibold tracking-tight">
                            {plan.title}
                          </h2>
                        </div>
                      </div>

                      <span
                        className="shrink-0 rounded-[4px] border px-2 py-0.5 font-mono text-[10px]"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.03)',
                          borderColor: 'var(--fc-border)',
                          color: 'var(--fc-accent-light)',
                        }}
                      >
                        {plan.level}
                      </span>
                    </div>

                    <p className="mt-2.5 text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                      {plan.subtitle}
                    </p>

                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {plan.topics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-[4px] px-2 py-0.5 text-[10px]"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.04)',
                            color: 'var(--fc-text-secondary)',
                          }}
                        >
                          {topic}
                        </span>
                      ))}
                    </div>

                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {plan.items.map((item) => (
                        <Link
                          key={item.problem_id}
                          to={`/workspace/${item.problem_id}`}
                          title={`${item.problem_id}: ${item.name} (${item.rating ?? 'Unrated'})`}
                          className="fc-focus rounded-[6px] border px-2 py-0.5 font-mono text-[10.5px] transition-colors hover:border-[var(--fc-border-amber)]"
                          style={{
                            borderColor:
                              item.user_status === 'solved'
                                ? 'rgba(72, 187, 120, 0.45)'
                                : 'var(--fc-border)',
                            backgroundColor:
                              item.user_status === 'solved'
                                ? 'rgba(72, 187, 120, 0.1)'
                                : 'rgba(8, 9, 11, 0.4)',
                            color:
                              item.user_status === 'solved'
                                ? 'var(--fc-success)'
                                : 'var(--fc-text-primary)',
                          }}
                        >
                          {item.problem_id}
                        </Link>
                      ))}
                    </div>

                    <div className="mt-3.5">
                      <div className="mb-1 flex items-center justify-between font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                        <span>
                          {activeHandle
                            ? `${plan.solved_count} / ${plan.problem_count} solved (${plan.attempted_count} attempted)`
                            : `Connect handle on Dashboard to track progress`}
                        </span>
                        {activeHandle && <span>{plan.completion_pct}%</span>}
                      </div>
                      <ProgressBar
                        value={activeHandle ? plan.completion_pct : 0}
                        label={`${plan.title} completion`}
                      />
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-3 font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      <span className="inline-flex items-center gap-1">
                        <Layers size={12} style={{ color: 'var(--fc-accent)' }} /> {plan.problem_count} problems
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} /> ~{plan.estimated_hours}h
                      </span>
                    </span>

                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setActivePlan(plan)}>
                        View Ladder
                      </Button>
                      <Link
                        to={`/workspace/${plan.continue_problem_id ?? plan.items[0]?.problem_id ?? '4A'}`}
                        className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-all duration-150 hover:border-[var(--fc-border-amber)] hover:text-[var(--fc-accent-light)]"
                        style={{
                          backgroundColor: 'rgba(255, 154, 54, 0.08)',
                          borderColor: 'var(--fc-accent-border)',
                          color: 'var(--fc-accent)',
                        }}
                      >
                        <span>Continue practice</span>
                        <ArrowRight size={13} />
                      </Link>
                    </div>
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}
        </>
      )}

      {/* TAB 2: CUSTOM STUDY LISTS */}
      {sectionTab === 'custom' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left: Lists Directory */}
          <div className="flex flex-col gap-2.5 lg:col-span-4">
            <SurfaceCard interactive={false} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase" style={{ color: 'var(--fc-accent-light)' }}>
                  <Lock size={11} /> Local Private Lists
                </span>
                <Button variant="ghost" size="sm" onClick={() => setShowCreateDialog(true)}>
                  <Plus size={12} />
                  <span>New</span>
                </Button>
              </div>

              {listsLoading ? (
                <LoadingSkeleton rows={3} />
              ) : customLists.length === 0 ? (
                <EmptyState
                  title="No custom lists yet"
                  description="Create a personalized DSA sheet and add problems from the Problem Bank or Workspace."
                  action={
                    <Button variant="primary" size="sm" onClick={() => setShowCreateDialog(true)}>
                      Create First List
                    </Button>
                  }
                />
              ) : (
                <div className="flex flex-col gap-2">
                  {customLists.map((list) => {
                    const active = list.id === selectedListId;
                    return (
                      <button
                        key={list.id}
                        type="button"
                        onClick={() => setSelectedListId(list.id)}
                        className="fc-focus flex w-full cursor-pointer flex-col gap-1.5 rounded-[9px] border p-3 text-left transition-colors"
                        style={{
                          borderColor: active ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                          backgroundColor: active ? 'var(--fc-accent-soft)' : 'var(--fc-bg-editor)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display truncate text-[14px] font-semibold">
                            {list.title}
                          </span>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                            {list.item_count}
                          </span>
                        </div>
                        <ProgressBar
                          value={activeHandle ? list.completion_pct : 0}
                          label={`${list.title} progress`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>
          </div>

          {/* Right: Selected List Manager */}
          <div className="lg:col-span-8">
            {selectedList ? (
              <SurfaceCard interactive={false} className="p-5">
                {editingListId === selectedList.id ? (
                  <form
                    onSubmit={(e) => handleRenameSubmit(e, selectedList.id)}
                    className="mb-4 flex flex-col gap-2.5 rounded-[9px] border p-3.5"
                    style={{ borderColor: 'var(--fc-border)', backgroundColor: 'var(--fc-bg-editor)' }}
                  >
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      aria-label="Edit list title"
                      className="rounded border px-3 py-1.5 text-[13px] font-semibold outline-none"
                      style={{
                        backgroundColor: 'var(--fc-bg-panel)',
                        borderColor: 'var(--fc-border)',
                        color: 'var(--fc-text-primary)',
                      }}
                    />
                    <input
                      type="text"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="List description..."
                      aria-label="Edit list description"
                      className="rounded border px-3 py-1.5 text-[12px] outline-none"
                      style={{
                        backgroundColor: 'var(--fc-bg-panel)',
                        borderColor: 'var(--fc-border)',
                        color: 'var(--fc-text-primary)',
                      }}
                    />
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="ghost" size="sm" onClick={() => setEditingListId(null)}>
                        Cancel
                      </Button>
                      <Button type="submit" variant="primary" size="sm">
                        Save List Details
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[20px] font-bold">{selectedList.title}</h2>
                      {selectedList.description && (
                        <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                          {selectedList.description}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-3 font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                        <span>{selectedList.item_count} problems</span>
                        {activeHandle && (
                          <span>
                            {selectedList.solved_count} solved · {selectedList.attempted_count} attempted ·{' '}
                            {selectedList.completion_pct}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {selectedList.continue_problem_id && (
                        <Link
                          to={`/workspace/${selectedList.continue_problem_id}`}
                          className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium"
                          style={{
                            backgroundColor: 'rgba(255, 154, 54, 0.1)',
                            borderColor: 'var(--fc-accent-border)',
                            color: 'var(--fc-accent)',
                          }}
                        >
                          <span>Continue Practice</span>
                          <ArrowRight size={13} />
                        </Link>
                      )}
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-label={`Rename ${selectedList.title}`}
                        onClick={() => {
                          setEditingListId(selectedList.id);
                          setEditTitle(selectedList.title);
                          setEditDesc(selectedList.description);
                        }}
                      >
                        <Edit3 size={12} />
                        <span>Rename</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        aria-label={`Delete ${selectedList.title}`}
                        onClick={() => handleDeleteList(selectedList.id)}
                      >
                        <Trash2 size={12} />
                      </Button>
                    </div>
                  </div>
                )}

                <form onSubmit={handleAddProblem} className="mb-4 flex gap-2">
                  <input
                    type="text"
                    value={addProblemInput}
                    onChange={(e) => setAddProblemInput(e.target.value)}
                    placeholder="Add problem ID directly (e.g. 1850E, 4A)..."
                    aria-label="Add problem ID to custom list"
                    className="fc-focus min-w-0 flex-1 rounded-[7px] border px-3 py-1.5 font-mono text-[12px] outline-none"
                    style={{
                      backgroundColor: 'var(--fc-bg-editor)',
                      borderColor: 'var(--fc-border)',
                      color: 'var(--fc-text-primary)',
                    }}
                  />
                  <Button type="submit" variant="secondary" size="sm" disabled={!addProblemInput.trim()}>
                    <Plus size={12} />
                    <span>Add Problem</span>
                  </Button>
                </form>

                {!selectedList.items || selectedList.items.length === 0 ? (
                  <EmptyState
                    title="This custom list has no problems yet"
                    description="Enter a problem ID above or use the + button in the Problem Bank or Coding Workspace."
                  />
                ) : (
                  <div className="space-y-2">
                    {selectedList.items.map((item, idx) => (
                      <div
                        key={item.problem_id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border px-3.5 py-2.5"
                        style={{
                          backgroundColor: 'var(--fc-bg-editor)',
                          borderColor: 'var(--fc-border)',
                        }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span className="w-5 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                            {idx + 1}.
                          </span>
                          {item.user_status !== null && <StatusBadge status={item.user_status} />}
                          <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                            {item.problem_id}
                          </span>
                          <Link
                            to={`/workspace/${item.problem_id}`}
                            className="truncate text-[13px] font-medium hover:text-[var(--fc-accent)]"
                          >
                            {item.name}
                          </Link>
                          <RatingBadge rating={item.rating} />
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveItem(selectedList, idx, -1)}
                            aria-label={`Move ${item.problem_id} up`}
                            className="fc-focus cursor-pointer rounded p-1 disabled:opacity-30"
                            style={{ color: 'var(--fc-text-secondary)' }}
                          >
                            <ArrowUp size={13} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === (selectedList.items?.length ?? 1) - 1}
                            onClick={() => handleMoveItem(selectedList, idx, 1)}
                            aria-label={`Move ${item.problem_id} down`}
                            className="fc-focus cursor-pointer rounded p-1 disabled:opacity-30"
                            style={{ color: 'var(--fc-text-secondary)' }}
                          >
                            <ArrowDown size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveProblem(selectedList.id, item.problem_id)}
                            aria-label={`Remove ${item.problem_id} from list`}
                            className="fc-focus cursor-pointer rounded p-1 hover:text-[var(--fc-danger)]"
                            style={{ color: 'var(--fc-text-muted)' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </SurfaceCard>
            ) : (
              <SurfaceCard interactive={false} className="p-6">
                <EmptyState
                  title="Select or create a custom list"
                  description="Custom lists let you assemble and reorder your own Codeforces practice sheets."
                />
              </SurfaceCard>
            )}
          </div>
        </div>
      )}

      {/* Curated Plan Drawer / Modal */}
      {activePlan && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={activePlan.title}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-[14px] border shadow-2xl"
            style={{
              backgroundColor: 'var(--fc-bg-panel)',
              borderColor: 'var(--fc-border-strong)',
            }}
          >
            <div className="flex items-start justify-between gap-3 border-b p-5" style={{ borderColor: 'var(--fc-border)' }}>
              <div>
                <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-accent-light)' }}>
                  {activePlan.category} · {activePlan.level}
                </span>
                <h2 className="font-display mt-0.5 text-[20px] font-bold">{activePlan.title}</h2>
                <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                  {activePlan.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivePlan(null)}
                aria-label="Close plan details"
                className="fc-focus cursor-pointer rounded p-1 hover:bg-white/5"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-5">
              <div
                className="flex items-start gap-2 rounded-[8px] border px-3 py-2 text-[11px]"
                style={{
                  borderColor: 'var(--fc-border-amber)',
                  backgroundColor: 'rgba(255, 154, 54, 0.06)',
                  color: 'var(--fc-text-secondary)',
                }}
              >
                <AlertCircle size={14} className="mt-0.5 shrink-0" style={{ color: 'var(--fc-accent)' }} />
                <span>{activePlan.disclaimer}</span>
              </div>

              {activePlan.items.map((item) => (
                <div
                  key={item.problem_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[9px] border px-3.5 py-2.5"
                  style={{
                    backgroundColor: 'var(--fc-bg-editor)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                        #{item.order}
                      </span>
                      <span className="rounded px-1.5 py-0.5 font-mono text-[9.5px]" style={{ backgroundColor: 'var(--fc-accent-soft)', color: 'var(--fc-accent-light)' }}>
                        {item.stage}
                      </span>
                      {item.user_status !== null && <StatusBadge status={item.user_status} />}
                      <span className="font-mono text-[11px] font-semibold" style={{ color: 'var(--fc-accent)' }}>
                        {item.problem_id}
                      </span>
                      <Link
                        to={`/workspace/${item.problem_id}`}
                        className="font-medium hover:text-[var(--fc-accent)]"
                      >
                        {item.name}
                      </Link>
                      <RatingBadge rating={item.rating} />
                    </div>
                    <p className="mt-1 text-[11.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      {item.rationale}
                    </p>
                  </div>

                  <Link
                    to={`/workspace/${item.problem_id}`}
                    className="fc-focus rounded-[6px] border px-2.5 py-1 font-mono text-[11px] hover:border-[var(--fc-border-amber)] hover:text-[var(--fc-accent)]"
                    style={{ borderColor: 'var(--fc-border)' }}
                  >
                    Solve
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Create Custom List Modal */}
      {showCreateDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Create custom list"
        >
          <form
            onSubmit={handleCreateList}
            className="w-full max-w-md rounded-[12px] border p-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--fc-bg-panel)',
              borderColor: 'var(--fc-border-strong)',
            }}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-display text-[17px] font-semibold">Create Custom Practice List</h2>
              <button
                type="button"
                onClick={() => setShowCreateDialog(false)}
                aria-label="Close create list dialog"
                className="cursor-pointer rounded p-1"
              >
                <X size={16} />
              </button>
            </div>
            <label className="mb-1 block font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              List Title
            </label>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Week 3 Greedy & Two Pointers"
              aria-label="Custom list title"
              className="mb-3 w-full rounded-[7px] border px-3 py-2 text-[13px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-editor)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
            <label className="mb-1 block font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Description (optional)
            </label>
            <textarea
              rows={3}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Goals or pattern focus for this sheet..."
              aria-label="Custom list description"
              className="mb-4 w-full rounded-[7px] border p-2.5 text-[12px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-editor)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setShowCreateDialog(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={!newTitle.trim()} loading={savingList}>
                Create List
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
