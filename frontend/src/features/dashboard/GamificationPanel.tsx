import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Flame,
  Pencil,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getGamificationSummary, updateGamificationGoals } from '../../api/client';
import { ApiGamificationSummary, ApiSubmissionItem } from '../../types';
import { useOptionalAuth } from '../../hooks/useAuth';
import { useOptionalToast } from '../../hooks/useToast';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Button } from '../../components/ui/Button';

interface GamificationPanelProps {
  recentSubmissions?: ApiSubmissionItem[];
  syncKey?: string | number;
}

export function GamificationPanel({ recentSubmissions = [], syncKey }: GamificationPanelProps) {
  const { authenticated, ownerKey, loading: authLoading } = useOptionalAuth();
  const { pushToast } = useOptionalToast();

  const [data, setData] = useState<ApiGamificationSummary | null>(null);
  const [editingGoals, setEditingGoals] = useState(false);
  const [dailyInput, setDailyInput] = useState('2');
  const [weeklyInput, setWeeklyInput] = useState('10');
  const [savingGoals, setSavingGoals] = useState(false);
  const [showAllAchievements, setShowAllAchievements] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    getGamificationSummary(controller.signal)
      .then((res) => {
        setData(res);
        setDailyInput(String(res.goals.daily_goal));
        setWeeklyInput(String(res.goals.weekly_goal));
        if (res.newly_awarded && res.newly_awarded.length > 0 && res.is_verified_account) {
          pushToast({
            kind: 'milestone',
            title: `Earned +${res.newly_awarded.reduce((a, b) => a + b.xp, 0)} ForceCode XP`,
            description: res.newly_awarded.map((e) => e.title).slice(0, 3).join(' · '),
          });
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, [authLoading, ownerKey, syncKey, pushToast]);

  const handleSaveGoals = async () => {
    const d = Math.max(1, Math.min(20, Number(dailyInput) || 2));
    const w = Math.max(d, Math.min(100, Number(weeklyInput) || 10));
    setSavingGoals(true);
    try {
      const updated = await updateGamificationGoals(d, w);
      setData((prev) =>
        prev
          ? {
              ...prev,
              goals: {
                ...prev.goals,
                daily_goal: updated.daily_goal,
                weekly_goal: updated.weekly_goal,
              },
            }
          : prev,
      );
      setEditingGoals(false);
      pushToast({ kind: 'success', title: 'Practice goals updated' });
    } catch {
      pushToast({ kind: 'error', title: 'Unable to update practice goals' });
    } finally {
      setSavingGoals(false);
    }
  };

  // Determine honest Continue Practicing candidate from real recent submissions
  const recentAttempted = recentSubmissions.find((s) => s.verdict && s.verdict !== 'OK');

  if (!data) return null;

  const visibleAchievements = showAllAchievements
    ? data.achievements
    : data.achievements.slice(0, 6);

  return (
    <div className="flex flex-col gap-3.5" data-testid="gamification-section">
      {/* Row 1: ForceCode XP Level + Daily/Weekly Goals + Rating Milestone & Continue */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* XP & Practice Level Card */}
        <SurfaceCard as="section" className="p-5 lg:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[1.2px]" style={{ color: 'var(--fc-accent-light)' }}>
                FORCECODE PRACTICE XP
              </span>
              <div className="mt-1 flex items-baseline gap-2">
                <h2 className="font-display text-[24px] font-bold">Level {data.level}</h2>
                <span className="font-mono text-[12px]" style={{ color: 'var(--fc-accent)' }}>
                  {data.xp_total.toLocaleString()} XP
                </span>
              </div>
            </div>
            <Sparkles size={17} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
          </div>

          <div className="mt-3">
            <div className="mb-1 flex justify-between font-mono text-[10.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
              <span>Progress to Level {data.level + 1}</span>
              <span>
                {data.current_level_xp} / {data.next_level_xp} XP
              </span>
            </div>
            <ProgressBar value={data.current_level_xp} max={Math.max(1, data.next_level_xp)} />
          </div>

          <p className="mt-3 text-[11px] leading-relaxed" style={{ color: 'var(--fc-text-muted)' }}>
            {authenticated
              ? data.disclaimer
              : 'Sign in with Codeforces (OIDC) to earn verified one-time XP per solved problem, note, and revision.'}
          </p>
        </SurfaceCard>

        {/* Daily / Weekly Goals + Period Summaries */}
        <SurfaceCard as="section" className="p-5 lg:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display flex items-center gap-1.5 text-[15px] font-semibold">
              <Target size={15} style={{ color: 'var(--fc-accent)' }} />
              <span>Practice Goals &amp; Tempo</span>
            </h2>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setEditingGoals((v) => !v)}
              aria-label="Edit daily and weekly goals"
            >
              <Pencil size={11} />
              <span>{editingGoals ? 'Close' : 'Edit'}</span>
            </Button>
          </div>

          {editingGoals ? (
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <label className="text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                Daily AC
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={dailyInput}
                  onChange={(e) => setDailyInput(e.target.value)}
                  className="mt-1 block w-20 rounded border bg-transparent px-2 py-1 font-mono text-[12px]"
                  style={{ borderColor: 'var(--fc-border-strong)', color: 'var(--fc-text-primary)' }}
                />
              </label>
              <label className="text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                Weekly AC
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={weeklyInput}
                  onChange={(e) => setWeeklyInput(e.target.value)}
                  className="mt-1 block w-20 rounded border bg-transparent px-2 py-1 font-mono text-[12px]"
                  style={{ borderColor: 'var(--fc-border-strong)', color: 'var(--fc-text-primary)' }}
                />
              </label>
              <Button variant="primary" size="sm" loading={savingGoals} onClick={handleSaveGoals}>
                Save
              </Button>
            </div>
          ) : (
            <div className="mt-3 space-y-2.5">
              <div>
                <div className="mb-1 flex justify-between font-mono text-[11px]">
                  <span style={{ color: 'var(--fc-text-secondary)' }}>Daily Goal (Today UTC)</span>
                  <span style={{ color: 'var(--fc-text-primary)' }}>
                    {data.goals.daily_completed} / {data.goals.daily_goal} solved
                  </span>
                </div>
                <ProgressBar value={data.goals.daily_completed} max={Math.max(1, data.goals.daily_goal)} />
              </div>

              <div>
                <div className="mb-1 flex justify-between font-mono text-[11px]">
                  <span style={{ color: 'var(--fc-text-secondary)' }}>Weekly Goal (7d UTC)</span>
                  <span style={{ color: 'var(--fc-text-primary)' }}>
                    {data.goals.weekly_completed} / {data.goals.weekly_goal} solved
                  </span>
                </div>
                <ProgressBar value={data.goals.weekly_completed} max={Math.max(1, data.goals.weekly_goal)} />
              </div>
            </div>
          )}

          <div
            className="mt-3 grid grid-cols-2 gap-2 rounded-[8px] border p-2.5 font-mono text-[10.5px]"
            style={{ backgroundColor: 'rgba(255,255,255,0.02)', borderColor: 'var(--fc-border)' }}
          >
            <div>
              <span style={{ color: 'var(--fc-text-muted)' }}>7d Activity:</span>{' '}
              <span style={{ color: 'var(--fc-text-primary)' }}>
                {data.periods.weekly_submissions} subs · {data.periods.weekly_solved} AC
              </span>
            </div>
            <div>
              <span style={{ color: 'var(--fc-text-muted)' }}>30d Activity:</span>{' '}
              <span style={{ color: 'var(--fc-text-primary)' }}>
                {data.periods.monthly_submissions} subs · {data.periods.monthly_solved} AC
              </span>
            </div>
          </div>
        </SurfaceCard>

        {/* Rating Milestone + Continue Practicing */}
        <SurfaceCard as="section" className="flex flex-col justify-between gap-3 p-5 lg:col-span-4">
          <div>
            <h2 className="font-display flex items-center gap-1.5 text-[15px] font-semibold">
              <TrendingUp size={15} style={{ color: 'var(--fc-accent)' }} />
              <span>Rating Milestone &amp; Next Step</span>
            </h2>

            <div className="mt-2.5">
              <div className="mb-1 flex justify-between font-mono text-[11px]">
                <span style={{ color: 'var(--fc-text-secondary)' }}>
                  Next: {data.rating_milestone.target_rating} ({data.rating_milestone.target_rank})
                </span>
                <span style={{ color: 'var(--fc-accent-light)' }}>
                  {data.rating_milestone.max_rating ?? data.rating_milestone.current_rating ?? 'Unrated'}
                </span>
              </div>
              <ProgressBar value={data.rating_milestone.progress_pct} max={100} />
            </div>
          </div>

          <div
            className="rounded-[9px] border p-3"
            style={{
              backgroundColor: 'var(--fc-bg-editor)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div className="font-mono text-[9.5px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              Continue Practicing
            </div>
            {recentAttempted ? (
              <Link
                to={`/workspace/${recentAttempted.problem_id}`}
                className="fc-focus mt-1 flex items-center justify-between gap-2 text-[12px] font-medium hover:text-[var(--fc-accent)]"
              >
                <span className="truncate">
                  Retry <strong className="font-mono">{recentAttempted.problem_id}</strong> ·{' '}
                  {recentAttempted.problem_name}
                </span>
                <ArrowRight size={13} className="shrink-0" />
              </Link>
            ) : (
              <Link
                to="/skills"
                className="fc-focus mt-1 flex items-center justify-between gap-2 text-[12px] font-medium hover:text-[var(--fc-accent)]"
              >
                <span>Explore DSA Skill Tree &amp; recommended ladders</span>
                <ArrowRight size={13} className="shrink-0" />
              </Link>
            )}
          </div>
        </SurfaceCard>
      </div>

      {/* Row 2: Achievements & Recent XP Timeline */}
      <SurfaceCard as="section" className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display flex items-center gap-1.5 text-[15px] font-semibold">
              <Award size={15} style={{ color: 'var(--fc-accent)' }} />
              <span>Verified Practice Achievements</span>
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              {data.achievements.filter((a) => a.unlocked).length} of {data.achievements.length} unlocked ·
              separate from Codeforces rating
            </p>
          </div>
          {data.achievements.length > 6 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAllAchievements((v) => !v)}
            >
              {showAllAchievements ? 'Show fewer' : `Show all (${data.achievements.length})`}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {visibleAchievements.map((ach) => (
            <div
              key={ach.id}
              className="rounded-[10px] border p-3"
              style={{
                backgroundColor: ach.unlocked ? 'rgba(88, 185, 138, 0.06)' : 'rgba(255,255,255,0.015)',
                borderColor: ach.unlocked ? 'rgba(88, 185, 138, 0.32)' : 'var(--fc-border)',
              }}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  {ach.unlocked ? (
                    <CheckCircle2 size={14} style={{ color: 'var(--fc-success)' }} />
                  ) : (
                    <Flame size={14} style={{ color: 'var(--fc-text-muted)' }} />
                  )}
                  <span className="text-[12.5px] font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                    {ach.title}
                  </span>
                </div>
                <span className="font-mono text-[10px]" style={{ color: ach.unlocked ? 'var(--fc-success)' : 'var(--fc-text-muted)' }}>
                  {ach.progress}/{ach.target}
                </span>
              </div>
              <p className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--fc-text-secondary)' }}>
                {ach.description}
              </p>
            </div>
          ))}
        </div>

        {data.recent_events.length > 0 && (
          <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--fc-border)' }}>
            <div className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
              <ShieldCheck size={12} style={{ color: '#3ecf8e' }} />
              Recent Practice Activity Ledger (Deduplicated)
            </div>
            <div className="flex flex-wrap gap-2">
              {data.recent_events.slice(0, 6).map((ev) => (
                <span
                  key={ev.event_key}
                  className="rounded border px-2 py-1 font-mono text-[10.5px]"
                  style={{
                    borderColor: 'var(--fc-border)',
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    color: 'var(--fc-text-secondary)',
                  }}
                >
                  {ev.title}{' '}
                  <strong style={{ color: 'var(--fc-accent)' }}>+{ev.xp_amount} XP</strong>
                </span>
              ))}
            </div>
          </div>
        )}
      </SurfaceCard>
    </div>
  );
}
