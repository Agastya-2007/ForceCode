import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Flame, Layers, TrendingUp } from 'lucide-react';
import { SAMPLE_PROBLEMS, SAMPLE_USER } from '../../data/mockData';
import { ProblemPreview, ProblemStatus, ThemeMode } from '../../types';
import { ComputationalSphere } from '../../components/ComputationalSphere';
import { SampleDataBanner } from '../../components/SampleDataBanner';
import { RatingBadge } from '../../components/RatingBadge';
import { StatusBadge } from '../../components/StatusBadge';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { TopicPill } from '../../components/ui/TopicPill';
import { SearchInput } from '../../components/ui/SearchInput';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { EmptyState } from '../../components/ui/EmptyState';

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

const STATUS_OPTIONS: DropdownOption<'all' | ProblemStatus>[] = [
  { value: 'all', label: 'All' },
  { value: 'solved', label: 'Solved' },
  { value: 'attempted', label: 'Attempted' },
  { value: 'unsolved', label: 'Unsolved' },
];

const RATING_OPTIONS: DropdownOption<RatingBucket>[] = [
  { value: 'all', label: 'All' },
  { value: '800-1100', label: '800 – 1100' },
  { value: '1200-1400', label: '1200 – 1400' },
  { value: '1500+', label: '1500+' },
];

const SORT_OPTIONS: DropdownOption<SortOption>[] = [
  { value: 'popular', label: 'Most solved ↓' },
  { value: 'rating-asc', label: 'Rating: Low → High' },
  { value: 'rating-desc', label: 'Rating: High → Low' },
];

interface ProblemsPageProps {
  theme: ThemeMode;
}

export function ProblemsPage({ theme }: ProblemsPageProps) {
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

  const resetFilters = () => {
    setSearch('');
    setSelectedTopic('all');
    setStatusFilter('all');
    setRatingBucket('all');
    setSortBy('popular');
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
  const solvedPct = Math.round((solvedCount / problems.length) * 100);

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col px-4 pt-3 pb-9 sm:px-6 lg:px-[42px]">
      {/* Hero Composition with Computational Particle Sphere */}
      <section className="relative isolate flex min-h-[290px] items-center overflow-hidden px-1 py-10 sm:min-h-[318px] sm:px-3">
        <div
          className="pointer-events-none absolute top-0 -right-1 z-0 h-full w-[88%] opacity-35 sm:w-[62%] sm:opacity-60 lg:w-[49%] lg:opacity-90"
          style={{
            maskImage: 'linear-gradient(90deg, transparent, black 20%, black 85%, transparent)',
            WebkitMaskImage: 'linear-gradient(90deg, transparent, black 20%, black 85%, transparent)',
          }}
        >
          <ComputationalSphere theme={theme} />
          <div
            className="absolute right-5 bottom-4 font-mono text-[9px] tracking-[1.6px]"
            style={{ color: 'var(--fc-accent)', opacity: 0.68 }}
          >
            FIG 01 / COMPUTATIONAL FIELD
          </div>
        </div>

        <div className="relative z-10 max-w-[680px]">
          <div
            className="flex items-center gap-2.5 font-mono text-[10px] tracking-[2.3px]"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            <i
              className="fc-dot-pulse inline-block h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: 'var(--fc-accent)' }}
            />
            <span>THE COMPETITIVE PROGRAMMING WORKSPACE</span>
          </div>

          <h1
            className="font-display mt-5 mb-4 text-[clamp(42px,5.8vw,78px)] leading-[0.99] font-bold tracking-[-0.07em]"
            style={{ color: 'var(--fc-text-primary)' }}
          >
            Think deeper.
            <span className="fc-hero-gradient block">Code stronger.</span>
          </h1>

          <p
            className="max-w-[490px] text-[14px] leading-[1.7] sm:text-[15px]"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            One problem at a time. Master algorithms, sharpen your intuition, and engineer your
            edge.
          </p>

          <div
            className="mt-6 flex items-center gap-4 font-mono text-[10px] tracking-[0.6px] sm:gap-5"
            style={{ color: 'var(--fc-text-muted)' }}
          >
            <span>
              <b className="font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                01
              </b>{' '}
              / THINK
            </span>
            <span>—</span>
            <span>
              <b className="font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                02
              </b>{' '}
              / SOLVE
            </span>
            <span>—</span>
            <span>
              <b className="font-medium" style={{ color: 'var(--fc-text-primary)' }}>
                03
              </b>{' '}
              / EVOLVE
            </span>
          </div>
        </div>
      </section>

      {/* Three Premium Statistics Cards */}
      <section className="mb-8 grid grid-cols-1 gap-3 md:grid-cols-3">
        <SurfaceCard as="article" className="min-h-[112px] px-[22px] py-5">
          <Layers
            size={18}
            className="absolute top-5 right-5"
            style={{ color: 'var(--fc-accent)', opacity: 0.8 }}
            aria-hidden="true"
          />
          <div
            className="text-[10px] font-semibold tracking-[1.1px] uppercase"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            PROBLEMS SOLVED
          </div>
          <div className="font-display mt-2 mb-0.5 text-[29px] leading-none font-semibold tracking-[-1px]">
            {String(solvedCount).padStart(2, '0')}{' '}
            <small className="font-sans text-[12px] font-normal tracking-normal" style={{ color: 'var(--fc-text-secondary)' }}>
              / {problems.length} listed
            </small>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
            Sample progress
          </div>
          <div className="absolute right-[22px] bottom-[22px] w-[28%]">
            <ProgressBar value={solvedPct} />
          </div>
        </SurfaceCard>

        <SurfaceCard as="article" className="min-h-[112px] px-[22px] py-5">
          <TrendingUp
            size={18}
            className="absolute top-5 right-5"
            style={{ color: 'var(--fc-accent)', opacity: 0.8 }}
            aria-hidden="true"
          />
          <div
            className="text-[10px] font-semibold tracking-[1.1px] uppercase"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            NEXT TARGET TIER
          </div>
          <div className="font-display mt-2 mb-0.5 text-[29px] leading-none font-semibold tracking-[-1px]">
            1400–1600
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
            Specialist · keep pushing
          </div>
        </SurfaceCard>

        <SurfaceCard as="article" className="min-h-[112px] px-[22px] py-5">
          <Flame
            size={18}
            className="absolute top-5 right-5"
            style={{ color: 'var(--fc-accent)', opacity: 0.8 }}
            aria-hidden="true"
          />
          <div
            className="text-[10px] font-semibold tracking-[1.1px] uppercase"
            style={{ color: 'var(--fc-text-secondary)' }}
          >
            DAILY STREAK
          </div>
          <div className="font-display mt-2 mb-0.5 text-[29px] leading-none font-semibold tracking-[-1px]">
            {SAMPLE_USER.currentStreakDays}{' '}
            <small className="font-sans text-[12px] font-normal tracking-normal" style={{ color: 'var(--fc-text-secondary)' }}>
              days
            </small>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
            Consistency is the algorithm.
          </div>
        </SurfaceCard>
      </section>

      {/* Problemset Section */}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
          <div>
            <h2 className="font-display text-[24px] leading-tight font-semibold tracking-[-0.7px]">
              Problemset
            </h2>
            <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
              Your training ground for better problem solving.
            </p>
          </div>
          <span className="font-mono text-[10px] tracking-wide" style={{ color: 'var(--fc-text-muted)' }}>
            {filteredProblems.length} OF {problems.length} PROBLEMS / SAMPLE DATA
          </span>
        </div>

        <SampleDataBanner context="Showing sample problems & progress metrics. Live Codeforces problemset sync (~10,000+ problems) is built in Phase 2–3." />

        {/* Topic Filter Pills */}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Topic filters">
          {TOPIC_PILLS.map((topic) => (
            <TopicPill
              key={topic}
              label={topic === 'all' ? 'All topics' : topic}
              active={selectedTopic === topic}
              onClick={() => setSelectedTopic(topic)}
            />
          ))}
        </div>

        {/* Glossy Problem Table & Interactive Toolbar */}
        <div
          className="overflow-hidden rounded-[12px] border backdrop-blur-[12px]"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border-strong)',
          }}
        >
          {/* Toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2.5 border-b px-4 py-3"
            style={{ borderColor: 'var(--fc-border)' }}
          >
            <div className="flex flex-1 flex-wrap items-center gap-2.5">
              <SearchInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search problem ID or title"
                aria-label="Search problems"
                enableGlobalShortcut
                className="min-w-[230px] flex-1 sm:max-w-[290px]"
              />

              <Dropdown
                label="Filter by status"
                prefix="Status:"
                value={statusFilter}
                options={STATUS_OPTIONS}
                onChange={setStatusFilter}
              />

              <Dropdown
                label="Filter by rating"
                prefix="Rating:"
                value={ratingBucket}
                options={RATING_OPTIONS}
                onChange={setRatingBucket}
              />
            </div>

            <div className="flex items-center gap-2">
              <Dropdown
                label="Sort problems"
                value={sortBy}
                options={SORT_OPTIONS}
                onChange={setSortBy}
              />

              <Button
                variant="secondary"
                size="sm"
                onClick={() => setHideTags((v) => !v)}
                aria-pressed={hideTags}
                style={
                  hideTags
                    ? {
                        background: 'var(--fc-accent-soft)',
                        borderColor: 'var(--fc-accent-border)',
                        color: 'var(--fc-accent-light)',
                      }
                    : undefined
                }
              >
                {hideTags ? <EyeOff size={13} /> : <Eye size={13} />}
                <span>{hideTags ? 'Tags Hidden' : 'Hide Tags'}</span>
              </Button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            {filteredProblems.length === 0 ? (
              <EmptyState
                title="No matching problems"
                description="No sample problems match the current search and filter combination."
                action={
                  <Button variant="secondary" size="sm" onClick={resetFilters}>
                    Reset filters
                  </Button>
                }
              />
            ) : (
              <table className="w-full border-collapse text-left text-[12px]">
                <thead>
                  <tr
                    className="border-b text-[9px] font-semibold tracking-[1px] uppercase"
                    style={{
                      borderColor: 'var(--fc-border)',
                      backgroundColor: 'rgba(255, 255, 255, 0.015)',
                      color: 'var(--fc-text-muted)',
                    }}
                  >
                    <th className="w-14 px-4 py-3">STATUS</th>
                    <th className="w-24 px-3 py-3">ID</th>
                    <th className="px-3 py-3">PROBLEM</th>
                    <th className="w-24 px-3 py-3">RATING</th>
                    <th className="hidden px-3 py-3 md:table-cell">TOPICS</th>
                    <th className="hidden w-28 px-3 py-3 text-right sm:table-cell">SOLVED</th>
                    <th className="w-16 px-4 py-3 text-center">SAVE</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredProblems.map((problem) => (
                    <tr
                      key={problem.id}
                      className="border-b transition-colors duration-150 last:border-b-0"
                      style={{ borderColor: 'var(--fc-border)' }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = 'var(--fc-bg-hover)';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = 'transparent';
                      }}
                    >
                      <td className="px-4 py-3">
                        <StatusBadge status={problem.status} />
                      </td>
                      <td
                        className="px-3 py-3 font-mono text-[10px]"
                        style={{ color: 'var(--fc-text-muted)' }}
                      >
                        {problem.id}
                      </td>
                      <td className="px-3 py-3 font-medium">
                        <Link
                          to={`/workspace/${problem.id}`}
                          className="fc-focus rounded transition-colors hover:text-[var(--fc-accent)]"
                          style={{ color: 'var(--fc-text-primary)' }}
                        >
                          {problem.name}
                        </Link>
                        {problem.userAttempts > 0 && (
                          <span
                            className="ml-2 font-mono text-[10px]"
                            style={{ color: 'var(--fc-text-muted)' }}
                          >
                            ({problem.userAttempts} {problem.userAttempts === 1 ? 'try' : 'tries'})
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <RatingBadge rating={problem.rating} />
                      </td>
                      <td className="hidden px-3 py-3 md:table-cell">
                        {hideTags ? (
                          <span
                            className="font-mono text-[10px] italic"
                            style={{ color: 'var(--fc-text-muted)' }}
                          >
                            Tags hidden (spoiler-free)
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {problem.tags.slice(0, 3).map((tag) => (
                              <span
                                key={tag}
                                className="rounded-[4px] px-1.5 py-0.5 text-[10px]"
                                style={{
                                  backgroundColor: 'rgba(255, 255, 255, 0.04)',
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
                        className="hidden px-3 py-3 text-right font-mono text-[10px] sm:table-cell"
                        style={{ color: 'var(--fc-text-muted)' }}
                      >
                        {problem.solvedCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => toggleBookmark(problem.id)}
                          aria-label={`Bookmark ${problem.name}`}
                          aria-pressed={problem.bookmarked}
                          className="fc-focus inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded transition-transform duration-150 active:scale-90"
                          style={{
                            color: problem.bookmarked ? 'var(--fc-accent)' : 'var(--fc-text-muted)',
                          }}
                        >
                          <span aria-hidden="true" className="text-[14px] leading-none">
                            {problem.bookmarked ? '◆' : '◇'}
                          </span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer
        className="mt-6 flex items-center justify-between gap-3 px-0.5 font-mono text-[9px] tracking-[0.7px]"
        style={{ color: 'var(--fc-text-muted)' }}
      >
        <span className="inline-flex items-center gap-1.5">
          <i
            className="fc-dot-pulse inline-block h-1 w-1 rounded-full"
            style={{ backgroundColor: 'var(--fc-accent)' }}
          />
          FORCECODE / PHASE 1.5 OBSIDIAN EMBER
        </span>
        <span>BEYOND BRUTE FORCE.</span>
      </footer>
    </div>
  );
}
