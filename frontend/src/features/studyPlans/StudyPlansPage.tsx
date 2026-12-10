import { ArrowRight, BookOpen, Clock, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SAMPLE_PROBLEMS, SAMPLE_STUDY_PLANS } from '../../data/mockData';
import { SampleDataBanner } from '../../components/SampleDataBanner';
import { RatingBadge } from '../../components/RatingBadge';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { ProgressBar } from '../../components/ui/ProgressBar';

export function StudyPlansPage() {
  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col gap-4 px-4 pt-5 pb-9 sm:px-6 lg:px-[42px]">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            STRUCTURED LADDERS
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Curated Study Plans & DSA Sheets
          </h1>
          <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
            Topic-wise Codeforces progressions organised by algorithmic pattern and rating tier.
          </p>
        </div>
        <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
          {SAMPLE_STUDY_PLANS.length} CURATED TRACKS / SAMPLE DATA
        </span>
      </div>

      <SampleDataBanner context="Curated DSA sheets & study plans preview. Custom SQLite study lists, revision queues & smart recommendations arrive in Phase 6." />

      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {SAMPLE_STUDY_PLANS.map((plan) => {
          const pct = Math.round((plan.solvedCount / plan.problemCount) * 100);
          const linkedProblems = SAMPLE_PROBLEMS.filter((p) =>
            plan.problemIds.includes(p.id),
          );

          return (
            <SurfaceCard key={plan.id} as="article" className="flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="grid h-8 w-8 place-items-center rounded-[8px] border"
                      style={{
                        backgroundColor: 'var(--fc-accent-soft)',
                        borderColor: 'var(--fc-accent-border)',
                        color: 'var(--fc-accent)',
                      }}
                    >
                      <BookOpen size={15} aria-hidden="true" />
                    </span>
                    <h2 className="font-display text-[16px] font-semibold tracking-tight">
                      {plan.title}
                    </h2>
                  </div>
                  <span
                    className="rounded-[4px] border px-2 py-0.5 font-mono text-[10px]"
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

                <div className="mt-3 flex flex-wrap gap-1.5">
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

                {linkedProblems.length > 0 && (
                  <div
                    className="mt-3.5 rounded-[9px] border p-2.5"
                    style={{
                      backgroundColor: 'rgba(8, 9, 11, 0.45)',
                      borderColor: 'var(--fc-border)',
                    }}
                  >
                    <p
                      className="mb-1.5 font-mono text-[9px] font-semibold tracking-[1px] uppercase"
                      style={{ color: 'var(--fc-text-muted)' }}
                    >
                      INCLUDED SAMPLE PROBLEMS
                    </p>
                    <div className="flex flex-col gap-1">
                      {linkedProblems.map((prob) => (
                        <Link
                          key={prob.id}
                          to={`/workspace/${prob.id}`}
                          className="fc-focus flex items-center justify-between rounded-[6px] px-2.5 py-1.5 text-[12px] transition-colors hover:bg-[var(--fc-bg-hover)]"
                        >
                          <span>
                            <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                              {prob.id}
                            </span>{' '}
                            <span style={{ color: 'var(--fc-text-primary)' }}>{prob.name}</span>
                          </span>
                          <RatingBadge rating={prob.rating} />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-5">
                <div
                  className="mb-2 flex items-center justify-between font-mono text-[11px]"
                  style={{ color: 'var(--fc-text-secondary)' }}
                >
                  <span className="inline-flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Layers size={12} style={{ color: 'var(--fc-accent)' }} /> {plan.solvedCount}/
                      {plan.problemCount} solved
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> ~{plan.estimatedHours}h
                    </span>
                  </span>
                  <span className="font-semibold" style={{ color: 'var(--fc-accent)' }}>
                    {pct}%
                  </span>
                </div>

                <ProgressBar value={pct} />

                <div className="mt-4 flex justify-end">
                  <Link
                    to={`/workspace/${plan.problemIds[0] ?? '1850E'}`}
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
          );
        })}
      </div>
    </div>
  );
}
