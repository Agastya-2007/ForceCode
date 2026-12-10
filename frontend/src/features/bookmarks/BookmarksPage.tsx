import {
  Bookmark,
  Check,
  Edit3,
  ExternalLink,
  Lock,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { useBookmarks } from '../../hooks/useBookmarks';
import { ApiBookmarkItem } from '../../types';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { Button } from '../../components/ui/Button';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchInput } from '../../components/ui/SearchInput';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TopicPill } from '../../components/ui/TopicPill';

const PRESET_CATEGORIES = ['General', 'To Solve', 'Must Revise', 'Trick / Pattern', 'Contest Prep'];

export function BookmarksPage() {
  const { activeHandle } = useActiveHandle();
  const { bookmarkItems, toggleBookmark, updateBookmarkMeta } = useBookmarks(activeHandle);

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedLabel, setSelectedLabel] = useState('all');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState('General');
  const [editLabelsInput, setEditLabelsInput] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const categoryOptions: DropdownOption<string>[] = useMemo(() => {
    const unique = new Set<string>(PRESET_CATEGORIES);
    bookmarkItems.forEach((b) => unique.add(b.category));
    return [
      { value: 'all', label: 'All Categories' },
      ...Array.from(unique)
        .sort()
        .map((c) => ({ value: c, label: c })),
    ];
  }, [bookmarkItems]);

  const allLabels = useMemo(() => {
    const set = new Set<string>();
    bookmarkItems.forEach((b) => b.labels.forEach((l) => set.add(l)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [bookmarkItems]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookmarkItems.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (
        selectedLabel !== 'all' &&
        !item.labels.some((l) => l.toLowerCase() === selectedLabel.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.problem_id.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.labels.some((l) => l.toLowerCase().includes(q)) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [bookmarkItems, search, selectedCategory, selectedLabel]);

  const startEdit = (item: ApiBookmarkItem) => {
    setEditingId(item.problem_id);
    setEditCategory(item.category || 'General');
    setEditLabelsInput(item.labels.join(', '));
  };

  const handleSaveMeta = async (e: FormEvent, problemId: string) => {
    e.preventDefault();
    if (savingEdit) return;
    setSavingEdit(true);
    try {
      const labels = editLabelsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      await updateBookmarkMeta(problemId, editCategory.trim() || 'General', labels);
      setEditingId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col gap-5 px-4 pt-5 pb-10 sm:px-6 lg:px-[42px]">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            PERSONAL SAVED LIBRARY
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Bookmarked Problems
          </h1>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
            Organise saved problems with categories and personal labels. Synced to local SQLite
            storage.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px]"
            style={{
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-muted)',
            }}
          >
            <Lock size={10} />
            Local Private ({bookmarkItems.length})
          </span>
        </div>
      </div>

      {/* Filters Toolbar */}
      <SurfaceCard interactive={false} className="p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <SearchInput
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search bookmarks by ID, title, or personal label..."
            aria-label="Search bookmarked problems"
            className="min-w-[230px] flex-1"
          />

          <Dropdown
            label="Filter bookmark category"
            prefix="Category:"
            value={selectedCategory}
            options={categoryOptions}
            onChange={setSelectedCategory}
          />
        </div>

        {allLabels.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span
              className="mr-1 inline-flex items-center gap-1 font-mono text-[10px]"
              style={{ color: 'var(--fc-text-muted)' }}
            >
              <Tag size={11} /> Labels:
            </span>
            <TopicPill
              label="All"
              active={selectedLabel === 'all'}
              onClick={() => setSelectedLabel('all')}
            />
            {allLabels.map((lbl) => (
              <TopicPill
                key={lbl}
                label={lbl}
                active={selectedLabel === lbl}
                onClick={() => setSelectedLabel((prev) => (prev === lbl ? 'all' : lbl))}
              />
            ))}
          </div>
        )}
      </SurfaceCard>

      {/* Bookmarks List */}
      {bookmarkItems.length === 0 ? (
        <SurfaceCard interactive={false} className="p-6">
          <EmptyState
            icon={<Bookmark size={22} />}
            title="No bookmarked problems yet"
            description="Bookmark problems from the Problem Bank or inside the Coding Workspace to organize them here by category and label."
            action={
              <Link
                to="/"
                className="fc-focus inline-flex items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium"
                style={{
                  backgroundColor: 'var(--fc-accent-soft)',
                  borderColor: 'var(--fc-accent-border)',
                  color: 'var(--fc-accent-light)',
                }}
              >
                Browse Problem Bank
              </Link>
            }
          />
        </SurfaceCard>
      ) : filtered.length === 0 ? (
        <SurfaceCard interactive={false} className="p-6">
          <EmptyState
            title="No matching bookmarks"
            description="Clear your search query or category/label filters to view all saved problems."
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('all');
                  setSelectedLabel('all');
                }}
              >
                Reset Filters
              </Button>
            }
          />
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((item) => {
            const isEditing = editingId === item.problem_id;
            return (
              <SurfaceCard key={item.problem_id} as="article" className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="font-mono text-[11px] font-semibold"
                          style={{ color: 'var(--fc-accent)' }}
                        >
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
                          {item.category}
                        </span>
                      </div>

                      <Link
                        to={`/workspace/${item.problem_id}`}
                        className="font-display fc-focus mt-1.5 block truncate text-[16px] font-semibold hover:text-[var(--fc-accent)]"
                      >
                        {item.name}
                      </Link>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(item))}
                        aria-label={`Edit bookmark ${item.problem_id}`}
                        className="fc-focus cursor-pointer rounded p-1.5 transition-colors hover:text-[var(--fc-accent)]"
                        style={{ color: 'var(--fc-text-secondary)' }}
                      >
                        {isEditing ? <X size={14} /> : <Edit3 size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBookmark(item.problem_id)}
                        aria-label={`Remove bookmark ${item.problem_id}`}
                        className="fc-focus cursor-pointer rounded p-1.5 transition-colors hover:text-[var(--fc-danger)]"
                        style={{ color: 'var(--fc-text-muted)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Personal Labels & Topic Tags */}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {item.labels.map((lbl) => (
                      <span
                        key={lbl}
                        className="inline-flex items-center gap-1 rounded-[5px] border px-2 py-0.5 font-mono text-[10px]"
                        style={{
                          borderColor: 'var(--fc-border-amber)',
                          color: 'var(--fc-accent-light)',
                        }}
                      >
                        #{lbl}
                      </span>
                    ))}
                    {item.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-[4px] px-1.5 py-0.5 text-[10px]"
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.04)',
                          color: 'var(--fc-text-muted)',
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  {isEditing && (
                    <form
                      onSubmit={(e) => handleSaveMeta(e, item.problem_id)}
                      className="mt-3 rounded-[9px] border p-3"
                      style={{
                        backgroundColor: 'var(--fc-bg-editor)',
                        borderColor: 'var(--fc-border)',
                      }}
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                            Category
                          </label>
                          <input
                            type="text"
                            value={editCategory}
                            onChange={(e) => setEditCategory(e.target.value)}
                            list="bookmark-category-suggestions"
                            aria-label="Bookmark category"
                            className="w-full rounded border px-2 py-1 text-[11.5px] outline-none"
                            style={{
                              backgroundColor: 'var(--fc-bg-panel)',
                              borderColor: 'var(--fc-border)',
                              color: 'var(--fc-text-primary)',
                            }}
                          />
                          <datalist id="bookmark-category-suggestions">
                            {PRESET_CATEGORIES.map((c) => (
                              <option key={c} value={c} />
                            ))}
                          </datalist>
                        </div>

                        <div>
                          <label className="mb-1 block font-mono text-[9px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                            Personal Labels (comma-separated)
                          </label>
                          <input
                            type="text"
                            value={editLabelsInput}
                            onChange={(e) => setEditLabelsInput(e.target.value)}
                            placeholder="binary-search, tricky-case"
                            aria-label="Bookmark personal labels"
                            className="w-full rounded border px-2 py-1 text-[11.5px] outline-none"
                            style={{
                              backgroundColor: 'var(--fc-bg-panel)',
                              borderColor: 'var(--fc-border)',
                              color: 'var(--fc-text-primary)',
                            }}
                          />
                        </div>
                      </div>
                      <div className="mt-2.5 flex justify-end gap-2">
                        <Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                          Cancel
                        </Button>
                        <Button type="submit" variant="primary" size="sm" loading={savingEdit}>
                          <Check size={11} />
                          <span>Save</span>
                        </Button>
                      </div>
                    </form>
                  )}
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t pt-2.5 text-[11px]" style={{ borderColor: 'var(--fc-border)' }}>
                  <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                    {item.contest_name || 'Codeforces Archive'}
                  </span>
                  <Link
                    to={`/workspace/${item.problem_id}`}
                    className="inline-flex items-center gap-1 font-medium hover:text-[var(--fc-accent-light)]"
                    style={{ color: 'var(--fc-accent)' }}
                  >
                    <span>Open Workspace</span>
                    <ExternalLink size={11} />
                  </Link>
                </div>
              </SurfaceCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
