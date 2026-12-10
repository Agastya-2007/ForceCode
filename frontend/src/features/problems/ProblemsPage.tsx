import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpDown,
  Bookmark,
  Eye,
  EyeOff,
  Flame,
  Search,
  Sparkles,
} from 'lucide-react';
import { SAMPLE_PROBLEMS, SAMPLE_USER } from '../../data/mockData';
import { ProblemPreview, ProblemStatus } from '../../types';
import { SampleDataBanner } from '../../components/SampleDataBanner';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';

const TOPIC_PILLS = [
  'all',
  'binary search',
  'dp',
  'graphs',
  'math',
  'implementation',
  'data structures',
];

type SortOption = 'popular' | 'rating-asc' | 'rating-desc';
type RatingBucket = 'all' | '800-1100' | '1200-1400' | '1500+';

export function ProblemsPage() {
  const [problems, setProblems] = useState<ProblemPreview[]>(SAMPLE_PROBLEMS);
  const [search, setSearch] = useState('');
  const [selectedTopic, setSelectedTopic] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ProblemStatus>('all');
  const [ratingBucket, setRatingBucket] = useState<RatingBucket>('all');
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [hideTags, setHideTags] = useState(false);

  const toggleBookmark = (id: string) => {
    setProblems((prev) =>
      prev.map((p) => (p.id === id ? { ...p, bookmarked: !p.bookmarked } : p)),
    );
  };

  const filteredProblems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return problems
      .filter((p) => {
        if (q && !p.id.toLowerCase().includes(q) && !p.name.toLowerCase().includes(q)) {
          return false;
        }
        if (selectedTopic !== 'all' && !p.tags.includes(selectedTopic)) {
          return false;
        }
        if (statusFilter !== 'all' && p.status !== statusFilter) {
          return false;
        }
        if (ratingBucket === '800-1100' && (p.rating < 800 || p.rating > 1100)) return false;
        if (ratingBucket === '1200-1400' && (p.rating < 1200 || p.rating > 1400)) return false;
        if (ratingBucket === '1500+' && p.rating < 1500) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'rating-asc') return a.rating - b.rating;
        if (sortBy === 'rating-desc') return b.rating - a.rating;
        return b.solvedCount - a.solvedCount;
      });
  }, [problems, search, selectedTopic, statusFilter, ratingBucket, sortBy]);

  const solvedCount = problems.filter((p) => p.status === 'solved').length;

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-4">
      <SampleDataBanner context="Showing sample problems & progress metrics. Live Codeforces problemset sync (~10,000+ problems) is built in Phase 2–3." />

      {/* Compact Top Metrics Strip */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        <div
          className="flex items-center justify-between rounded-md border px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
              Sample Progress
            </p>
            <p className="mt-0.5 font-mono text-[16px] font-semibold">
              {solvedCount}{' '}
              <span className="text-[12px] font-normal" style={{ color: 'var(--fc-text-secondary)' }}>
                / {problems.length} listed
              </span>
            </p>
          </div>
          <div className="h-2 w-24 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--fc-bg-elevated)' }}>
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{
                width: `${Math.round((solvedCount / problems.length) * 100)}%`,
                backgroundColor: 'var(--fc-accent)',
              }}
            />
          </div>
        </div>

        <div
          className="flex items-center justify-between rounded-md border px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
              Next Target Tier
            </p>
            <p className="mt-0.5 text-[14px] font-semibold">
              1400 – 1600 <span style={{ color: 'var(--fc-text-secondary)' }}>(Specialist)</span>
            </p>
          </div>
          <Sparkles size={16} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
        </div>

        <div
          className="flex items-center justify-between rounded-md border px-3.5 py-2.5"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
              Daily Streak (Sample)
            </p>
            <p className="mt-0.5 font-mono text-[16px] font-semibold">
              {SAMPLE_USER.currentStreakDays} days
            </p>
          </div>
          <Flame size={16} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
        </div>
      </div>

      {/* Topic Pills */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Topic filters">
        {TOPIC_PILLS.map((topic) => {
          const active = selectedTopic === topic;
          return (
            <button
              key={topic}
              type="button"
              onClick={() => setSelectedTopic(topic)}
              className="rounded-md border px-2.5 py-1 text-[12px] font-medium capitalize transition-colors duration-150"
              style={{
                backgroundColor: active ? 'var(--fc-accent-soft)' : 'var(--fc-bg-surface)',
                borderColor: active ? 'var(--fc-accent-border)' : 'var(--fc-border)',
                color: active ? 'var(--fc-accent)' : 'var(--fc-text-secondary)',
              }}
            >
              {topic === 'all' ? 'All Topics' : topic}
            </button>
          );
        })}
      </div>

      {/* Filter & Controls Toolbar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2.5"
        style={{
          backgroundColor: 'var(--fc-bg-surface)',
          borderColor: 'var(--fc-border)',
        }}
      >
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1 max-w-xs">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
              style={{ color: 'var(--fc-text-muted)' }}
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search problem ID or title..."
              aria-label="Search problems"
              className="w-full rounded border py-1.5 pr-2.5 pl-8 text-[12px] outline-none transition-colors duration-150"
              style={{
                backgroundColor: 'var(--fc-bg-elevated)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            />
          </div>

          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | ProblemStatus)}
            className="rounded border px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-primary)',
            }}
          >
            <option value="all">Status: All</option>
            <option value="solved">Solved</option>
            <option value="attempted">Attempted</option>
            <option value="unsolved">Unsolved</option>
          </select>

          <select
            aria-label="Filter by rating"
            value={ratingBucket}
            onChange={(e) => setRatingBucket(e.target.value as RatingBucket)}
            className="rounded border px-2.5 py-1.5 text-[12px] outline-none"
            style={{
              backgroundColor: 'var(--fc-bg-elevated)',
              borderColor: 'var(--fc-border)',
              color: 'var(--fc-text-primary)',
            }}
          >
            <option value="all">Rating: All</option>
            <option value="800-1100">800 – 1100</option>
            <option value="1200-1400">1200 – 1400</option>
            <option value="1500+">1500+</option>
          </select>

          <div className="flex items-center gap-1">
            <ArrowUpDown size={13} style={{ color: 'var(--fc-text-muted)' }} aria-hidden="true" />
            <select
              aria-label="Sort problems"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="rounded border px-2.5 py-1.5 text-[12px] outline-none"
              style={{
                backgroundColor: 'var(--fc-bg-elevated)',
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-primary)',
              }}
            >
              <option value="popular">Most Solved</option>
              <option value="rating-asc">Rating: Low → High</option>
              <option value="rating-desc">Rating: High → Low</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setHideTags((v) => !v)}
          aria-pressed={hideTags}
          className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[12px] font-medium transition-colors duration-150"
          style={{
            backgroundColor: hideTags ? 'var(--fc-accent-soft)' : 'var(--fc-bg-elevated)',
            borderColor: hideTags ? 'var(--fc-accent-border)' : 'var(--fc-border)',
            color: hideTags ? 'var(--fc-accent)' : 'var(--fc-text-secondary)',
          }}
        >
          {hideTags ? <EyeOff size={13} /> : <Eye size={13} />}
          <span>{hideTags ? 'Tags Hidden' : 'Hide Tags'}</span>
        </button>
      </div>

      {/* Dense Problem Table */}
      <div
        className="overflow-x-auto rounded-md border"
        style={{
          backgroundColor: 'var(--fc-bg-surface)',
          borderColor: 'var(--fc-border)',
        }}
      >
        <table className="w-full border-collapse text-left text-[13px]">
          <thead>
            <tr
              className="border-b text-[11px] font-semibold uppercase tracking-wider"
              style={{
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-muted)',
                backgroundColor: 'var(--fc-bg-elevated)',
              }}
            >
              <th className="w-12 px-3 py-2">Status</th>
              <th className="w-24 px-3 py-2">ID</th>
              <th className="px-3 py-2">Problem</th>
              <th className="w-24 px-3 py-2">Rating</th>
              <th className="hidden px-3 py-2 md:table-cell">Topics</th>
              <th className="hidden w-28 px-3 py-2 text-right sm:table-cell">Solved</th>
              <th className="w-16 px-3 py-2 text-center">Save</th>
            </tr>
          </thead>
          <tbody>
            {filteredProblems.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-[13px]"
                  style={{ color: 'var(--fc-text-muted)' }}
                >
                  No sample problems match the current filters.
                </td>
              </tr>
            ) : (
              filteredProblems.map((problem) => (
                <tr
                  key={problem.id}
                  className="border-b transition-colors duration-100 last:border-b-0"
                  style={{ borderColor: 'var(--fc-border)' }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = 'var(--fc-bg-hover)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                  <td className="px-3 py-2.5">
                    <StatusBadge status={problem.status} />
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    {problem.id}
                  </td>
                  <td className="px-3 py-2.5 font-medium">
                    <Link
                      to={`/workspace/${problem.id}`}
                      className="transition-colors duration-150 hover:underline"
                      style={{ color: 'var(--fc-text-primary)' }}
                    >
                      {problem.name}
                    </Link>
                    {problem.userAttempts > 0 && (
                      <span
                        className="ml-2 font-mono text-[11px]"
                        style={{ color: 'var(--fc-text-muted)' }}
                      >
                        ({problem.userAttempts} {problem.userAttempts === 1 ? 'try' : 'tries'})
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <RatingBadge rating={problem.rating} />
                  </td>
                  <td className="hidden px-3 py-2.5 md:table-cell">
                    {hideTags ? (
                      <span className="text-[11px] italic" style={{ color: 'var(--fc-text-muted)' }}>
                        Tags hidden (spoiler-free)
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {problem.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="rounded px-1.5 py-0.5 text-[11px]"
                            style={{
                              backgroundColor: 'var(--fc-bg-elevated)',
                              color: 'var(--fc-text-secondary)',
                            }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </td>
                  <td
                    className="hidden px-3 py-2.5 text-right font-mono text-[12px] sm:table-cell"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    {problem.solvedCount.toLocaleString()}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => toggleBookmark(problem.id)}
                      aria-label={`Bookmark ${problem.name}`}
                      aria-pressed={problem.bookmarked}
                      className="inline-flex h-7 w-7 items-center justify-center rounded transition-colors duration-150"
                      style={{
                        color: problem.bookmarked ? 'var(--fc-accent)' : 'var(--fc-text-muted)',
                      }}
                    >
                      <Bookmark
                        size={14}
                        fill={problem.bookmarked ? 'currentColor' : 'none'}
                      />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
