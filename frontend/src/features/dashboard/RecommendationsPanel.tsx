import {
  ArrowRight,
  Compass,
  ListPlus,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getRecommendations } from '../../api/client';
import { ApiRecommendationsResponse, RecommendationCategory } from '../../types';
import { AddToListModal } from '../../components/AddToListModal';
import { RatingBadge } from '../../components/RatingBadge';
import { Button } from '../../components/ui/Button';
import { Dropdown, DropdownOption } from '../../components/ui/Dropdown';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { SurfaceCard } from '../../components/ui/SurfaceCard';

interface RecommendationsPanelProps {
  activeHandle: string;
}

const TARGET_OPTIONS: DropdownOption<string>[] = [
  { value: 'auto', label: 'Auto (+200 Step)' },
  { value: '1000', label: 'Target 1000' },
  { value: '1200', label: 'Target 1200' },
  { value: '1400', label: 'Target 1400' },
  { value: '1600', label: 'Target 1600' },
  { value: '1800', label: 'Target 1800' },
  { value: '2000', label: 'Target 2000' },
];

const CATEGORY_META: Record<
  RecommendationCategory,
  { label: string; color: string }
> = {
  revision_due: { label: 'Revision Pick', color: '#FFDB9F' },
  unfinished_attempt: { label: 'Unfinished Attempt', color: '#F59E0B' },
  topic_gap: { label: 'Topic Focus', color: '#FF9A36' },
  rating_step: { label: 'Rating Step', color: '#85A9ED' },
};

export function RecommendationsPanel({ activeHandle }: RecommendationsPanelProps) {
  const [targetRating, setTargetRating] = useState<string>('auto');
  const [includeRevision, setIncludeRevision] = useState(true);
  const [data, setData] = useState<ApiRecommendationsResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listModalProblem, setListModalProblem] = useState<{ id: string; name: string } | null>(
    null,
  );

  const loadRecommendations = useCallback(
    async (signal?: AbortSignal) => {
      if (!activeHandle) {
        setData(null);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await getRecommendations(
          {
            handle: activeHandle,
            target_rating: targetRating === 'auto' ? null : Number(targetRating),
            limit: 6,
            include_revision: includeRevision,
          },
          signal,
        );
        setData(res);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to compute recommendations.');
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [activeHandle, targetRating, includeRevision],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadRecommendations(controller.signal);
    return () => controller.abort();
  }, [loadRecommendations]);

  return (
    <SurfaceCard interactive={false} className="p-5" data-testid="recommendations-panel">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <span
            className="inline-flex items-center gap-1.5 font-mono text-[10px] tracking-[1.5px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            <Compass size={12} />
            TRANSPARENT PRACTICE ENGINE
          </span>
          <h2 className="font-display mt-0.5 text-[18px] font-semibold">
            Smart Recommendations
          </h2>
          {data?.profile_summary && (
            <p className="mt-0.5 text-[11.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
              Band {data.profile_summary.recommended_band[0]}–{data.profile_summary.recommended_band[1]} ·
              Target {data.profile_summary.effective_target_rating} · Weak focus:{' '}
              {data.profile_summary.weak_topics.slice(0, 3).map((t) => t.tag).join(', ') || 'Balanced'}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Dropdown
            label="Target rating"
            value={targetRating}
            options={TARGET_OPTIONS}
            onChange={setTargetRating}
          />
          <button
            type="button"
            onClick={() => setIncludeRevision((v) => !v)}
            aria-pressed={includeRevision}
            className="fc-focus inline-flex cursor-pointer items-center gap-1 rounded-[7px] border px-2.5 py-1.5 font-mono text-[10.5px] transition-colors"
            style={{
              borderColor: includeRevision ? 'var(--fc-accent-border)' : 'var(--fc-border)',
              backgroundColor: includeRevision ? 'var(--fc-accent-soft)' : 'transparent',
              color: includeRevision ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
            }}
          >
            <RotateCcw size={11} />
            <span>Revision Picks</span>
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => loadRecommendations()}
            loading={loading}
            aria-label="Refresh recommendations"
          >
            <RefreshCw size={12} />
          </Button>
        </div>
      </div>

      {error ? (
        <p className="text-[12px]" style={{ color: 'var(--fc-danger)' }}>
          {error}
        </p>
      ) : loading && !data ? (
        <LoadingSkeleton rows={3} />
      ) : !data || data.items.length === 0 ? (
        <EmptyState
          icon={<Sparkles size={20} />}
          title="No recommendations generated yet"
          description="Sync your Codeforces submissions and ensure the local problem catalog is populated."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data.items.map((item) => {
            const meta = CATEGORY_META[item.category];
            return (
              <div
                key={item.problem_id}
                className="flex flex-col justify-between rounded-[10px] border p-3.5 transition-colors hover:border-[var(--fc-border-amber)]"
                style={{
                  backgroundColor: 'var(--fc-bg-editor)',
                  borderColor: 'var(--fc-border)',
                }}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span
                      className="rounded border px-1.5 py-0.5 font-mono text-[9.5px] font-medium"
                      style={{
                        borderColor: 'var(--fc-accent-border)',
                        backgroundColor: 'rgba(255, 154, 54, 0.08)',
                        color: meta.color,
                      }}
                    >
                      {meta.label}
                    </span>
                    <RatingBadge rating={item.rating} />
                  </div>

                  <Link
                    to={`/workspace/${item.problem_id}`}
                    className="font-display fc-focus mt-2 block truncate text-[14.5px] font-semibold hover:text-[var(--fc-accent)]"
                  >
                    <span className="mr-1.5 font-mono text-[11px]" style={{ color: 'var(--fc-accent)' }}>
                      {item.problem_id}
                    </span>
                    {item.name}
                  </Link>

                  <p className="mt-1.5 text-[11.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                    {item.reason}
                  </p>

                  {item.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {item.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded px-1.5 py-0.5 text-[9.5px]"
                          style={{
                            backgroundColor: 'rgba(255, 255, 255, 0.04)',
                            color: 'var(--fc-text-muted)',
                          }}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-3 flex items-center justify-between border-t pt-2.5" style={{ borderColor: 'var(--fc-border)' }}>
                  <button
                    type="button"
                    onClick={() => setListModalProblem({ id: item.problem_id, name: item.name })}
                    aria-label={`Add ${item.problem_id} to custom list`}
                    className="fc-focus inline-flex cursor-pointer items-center gap-1 font-mono text-[10.5px] hover:text-[var(--fc-accent)]"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    <ListPlus size={12} />
                    <span>Add to List</span>
                  </button>

                  <Link
                    to={`/workspace/${item.problem_id}`}
                    className="inline-flex items-center gap-1 font-mono text-[11px] font-medium hover:text-[var(--fc-accent-light)]"
                    style={{ color: 'var(--fc-accent)' }}
                  >
                    <span>Solve</span>
                    <ArrowRight size={12} />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {listModalProblem && (
        <AddToListModal
          problemId={listModalProblem.id}
          problemName={listModalProblem.name}
          activeHandle={activeHandle}
          onClose={() => setListModalProblem(null)}
        />
      )}
    </SurfaceCard>
  );
}
