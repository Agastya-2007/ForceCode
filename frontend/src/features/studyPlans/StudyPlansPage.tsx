import { ArrowRight, BookOpen, Clock, Layers } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SAMPLE_PROBLEMS, SAMPLE_STUDY_PLANS } from '../../data/mockData';
import { SampleDataBanner } from '../../components/SampleDataBanner';
import { RatingBadge } from '../../components/RatingBadge';

export function StudyPlansPage() {
  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-3.5 px-4 py-4">
      <SampleDataBanner context="Curated DSA sheets & study plans preview. Custom SQLite study lists, revision queues & smart recommendations arrive in Phase 6." />

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[16px] font-bold">Curated Study Plans & DSA Sheets</h1>
          <p className="text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
            Structured Codeforces ladders organised by algorithmic pattern and rating tier.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {SAMPLE_STUDY_PLANS.map((plan) => {
          const pct = Math.round((plan.solvedCount / plan.problemCount) * 100);
          const linkedProblems = SAMPLE_PROBLEMS.filter((p) =>
            plan.problemIds.includes(p.id),
          );

          return (
            <article
              key={plan.id}
              className="flex flex-col justify-between rounded-md border p-4 transition-colors duration-150"
              style={{
                backgroundColor: 'var(--fc-bg-surface)',
                borderColor: 'var(--fc-border)',
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen size={15} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
                    <h2 className="text-[14px] font-semibold">{plan.title}</h2>
                  </div>
                  <span
                    className="rounded px-2 py-0.5 font-mono text-[11px]"
                    style={{
                      backgroundColor: 'var(--fc-bg-elevated)',
                      color: 'var(--fc-text-secondary)',
                    }}
                  >
                    {plan.level}
                  </span>
                </div>

                <p className="mt-1.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                  {plan.subtitle}
                </p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {plan.topics.map((topic) => (
                    <span
                      key={topic}
                      className="rounded px-1.5 py-0.5 text-[11px]"
                      style={{
                        backgroundColor: 'var(--fc-bg-elevated)',
                        color: 'var(--fc-text-secondary)',
                      }}
                    >
                      {topic}
                    </span>
                  ))}
                </div>

                {linkedProblems.length > 0 && (
                  <div
                    className="mt-3 rounded border p-2"
                    style={{
                      backgroundColor: 'var(--fc-bg-canvas)',
                      borderColor: 'var(--fc-border)',
                    }}
                  >
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
                      Preview Problems
                    </p>
                    <div className="flex flex-col gap-1">
                      {linkedProblems.map((prob) => (
                        <Link
                          key={prob.id}
                          to={`/workspace/${prob.id}`}
                          className="flex items-center justify-between rounded px-2 py-1 text-[12px] transition-colors hover:opacity-90"
                          style={{ backgroundColor: 'var(--fc-bg-surface)' }}
                        >
                          <span>
                            <span className="font-mono" style={{ color: 'var(--fc-text-muted)' }}>
                              {prob.id}
                            </span>{' '}
                            {prob.name}
                          </span>
                          <RatingBadge rating={prob.rating} />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                  <span className="inline-flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <Layers size={12} /> {plan.solvedCount}/{plan.problemCount} solved
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Clock size={12} /> ~{plan.estimatedHours}h
                    </span>
                  </span>
                  <span className="font-mono font-semibold" style={{ color: 'var(--fc-accent)' }}>
                    {pct}%
                  </span>
                </div>

                <div
                  className="h-1.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--fc-bg-elevated)' }}
                >
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: 'var(--fc-accent)' }}
                  />
                </div>

                <div className="mt-3 flex justify-end">
                  <Link
                    to={`/workspace/${plan.problemIds[0] ?? '1850E'}`}
                    className="inline-flex items-center gap-1 text-[12px] font-medium"
                    style={{ color: 'var(--fc-accent)' }}
                  >
                    <span>Continue sheet</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
