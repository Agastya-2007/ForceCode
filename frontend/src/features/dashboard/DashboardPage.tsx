import { useState } from 'react';
import { Activity, Award, CheckCircle2, Flame, Lock, RefreshCw, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  SAMPLE_HEATMAP_DAYS,
  SAMPLE_PROBLEMS,
  SAMPLE_RATING_HISTORY,
  SAMPLE_SUBMISSIONS,
  SAMPLE_TOPIC_STATS,
  SAMPLE_USER,
} from '../../data/mockData';
import { SampleDataBanner } from '../../components/SampleDataBanner';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { Tooltip } from '../../components/ui/Tooltip';

function getHeatmapStyle(count: number): React.CSSProperties {
  if (count === 0) return { backgroundColor: 'rgba(255, 255, 255, 0.045)' };
  if (count === 1) return { backgroundColor: 'rgba(255, 154, 54, 0.25)' };
  if (count <= 3) return { backgroundColor: 'rgba(255, 154, 54, 0.48)' };
  if (count <= 5) return { backgroundColor: 'rgba(255, 154, 54, 0.74)' };
  return {
    backgroundColor: '#ff9a36',
    boxShadow: '0 0 8px rgba(255, 154, 54, 0.35)',
  };
}

export function DashboardPage() {
  const [hoveredRatingIdx, setHoveredRatingIdx] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<{ date: string; count: number } | null>(null);

  const minRating = Math.min(...SAMPLE_RATING_HISTORY.map((r) => r.rating)) - 60;
  const maxRating = Math.max(...SAMPLE_RATING_HISTORY.map((r) => r.rating)) + 60;
  const width = 480;
  const height = 160;

  const points = SAMPLE_RATING_HISTORY.map((pt, idx) => {
    const x = 22 + (idx / (SAMPLE_RATING_HISTORY.length - 1)) * (width - 44);
    const y =
      height - 26 - ((pt.rating - minRating) / (maxRating - minRating)) * (height - 48);
    return { x, y, ...pt };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPoints = `22,${height - 26} ${polylinePoints} ${width - 22},${height - 26}`;
  const activePoint =
    hoveredRatingIdx !== null ? points[hoveredRatingIdx] : points[points.length - 1];

  const solvedByTier = [
    { label: 'Newbie (800–1100)', count: SAMPLE_PROBLEMS.filter((p) => p.status === 'solved' && p.rating <= 1100).length, color: '#a6abb5' },
    { label: 'Pupil (1200–1300)', count: SAMPLE_PROBLEMS.filter((p) => p.status === 'solved' && p.rating >= 1200 && p.rating <= 1300).length, color: '#59bd8c' },
    { label: 'Specialist (1400–1500)', count: SAMPLE_PROBLEMS.filter((p) => p.status === 'solved' && p.rating >= 1400 && p.rating <= 1500).length, color: '#61b9d1' },
    { label: 'Expert+ (1600+)', count: SAMPLE_PROBLEMS.filter((p) => p.status === 'solved' && p.rating >= 1600).length, color: '#85a9ed' },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col gap-4 px-4 pt-5 pb-9 sm:px-6 lg:px-[42px]">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            ANALYTICS & TELEMETRY
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Performance Dashboard
          </h1>
        </div>
        <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
          PREVIEW PROFILE / {SAMPLE_USER.handle.toUpperCase()}
        </span>
      </div>

      <SampleDataBanner context="Dashboard metrics, rating chart, and activity heatmap show sample data. Live Codeforces sync & OIDC sign-in arrive in Phases 4 & 8." />

      {/* Profile Overview Card */}
      <SurfaceCard as="section" className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="font-display grid h-14 w-14 place-items-center rounded-[12px] border text-[20px] font-bold"
              style={{
                backgroundColor: 'var(--fc-accent-soft)',
                borderColor: 'var(--fc-accent-border)',
                color: 'var(--fc-accent)',
                boxShadow: '0 0 24px rgba(255, 154, 54, 0.14)',
              }}
            >
              DC
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-[19px] font-bold tracking-tight">
                  {SAMPLE_USER.handle}
                </h2>
                <span
                  className="rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold"
                  style={{
                    color: '#61b9d1',
                    borderColor: 'rgba(97, 185, 209, 0.45)',
                    backgroundColor: 'rgba(97, 185, 209, 0.08)',
                  }}
                >
                  {SAMPLE_USER.rank}
                </span>
                <span
                  className="inline-flex items-center gap-1 rounded-[4px] border px-2 py-0.5 font-mono text-[10px]"
                  style={{
                    borderColor: 'var(--fc-border)',
                    color: 'var(--fc-text-muted)',
                  }}
                >
                  <Lock size={10} /> OIDC Sign-in · Phase 8
                </span>
              </div>
              <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                Current Rating{' '}
                <span className="font-mono font-semibold" style={{ color: 'var(--fc-accent)' }}>
                  {SAMPLE_USER.rating}
                </span>{' '}
                · Peak{' '}
                <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                  {SAMPLE_USER.maxRating}
                </span>{' '}
                ({SAMPLE_USER.maxRank})
              </p>
            </div>
          </div>

          <Tooltip content="Codeforces API profile sync is wired in Phase 4">
            <Button variant="secondary" disabled>
              <RefreshCw size={13} />
              <span>Sync Codeforces (Phase 4)</span>
            </Button>
          </Tooltip>
        </div>
      </SurfaceCard>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: 'TOTAL SOLVED',
            value: SAMPLE_USER.totalSolved,
            sub: 'Unique problems (Sample)',
            icon: CheckCircle2,
          },
          {
            label: 'SUBMISSIONS',
            value: SAMPLE_USER.totalSubmissions,
            sub: 'All recorded verdicts',
            icon: Activity,
          },
          {
            label: 'ACCEPTANCE RATE',
            value: `${SAMPLE_USER.acceptanceRate}%`,
            sub: 'OK / total attempts',
            icon: Award,
          },
          {
            label: 'ACTIVE STREAK',
            value: `${SAMPLE_USER.currentStreakDays}d`,
            sub: 'Consecutive days',
            icon: Flame,
          },
        ].map(({ label, value, sub, icon: Icon }) => (
          <SurfaceCard key={label} className="p-4">
            <div className="flex items-center justify-between">
              <span
                className="text-[10px] font-semibold tracking-[1.1px]"
                style={{ color: 'var(--fc-text-secondary)' }}
              >
                {label}
              </span>
              <Icon size={15} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
            </div>
            <p className="font-display mt-2 text-[26px] leading-none font-bold tracking-[-0.04em]">
              {value}
            </p>
            <p className="mt-1.5 text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              {sub}
            </p>
          </SurfaceCard>
        ))}
      </div>

      {/* Rating History Chart + Activity Heatmap */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <SurfaceCard as="section" className="p-5 lg:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display flex items-center gap-1.5 text-[15px] font-semibold">
                <TrendingUp size={15} style={{ color: 'var(--fc-accent)' }} />
                <span>Rating History (Sample)</span>
              </h2>
              <p className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                {activePoint.contestName} ({activePoint.date}) ·{' '}
                <strong style={{ color: 'var(--fc-accent)' }}>{activePoint.rating}</strong>
              </p>
            </div>
            <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
              8 CONTESTS · HOVER POINTS
            </span>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-40 w-full overflow-visible"
            role="img"
            aria-label="Sample rating history chart"
          >
            <defs>
              <linearGradient id="fcDashRatingFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ff9a36" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#ff9a36" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points={areaPoints} fill="url(#fcDashRatingFill)" />
            <polyline
              fill="none"
              stroke="var(--fc-accent)"
              strokeWidth="2.2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
            {points.map((p, idx) => {
              const active = hoveredRatingIdx === idx;
              return (
                <g
                  key={p.contestName}
                  onMouseEnter={() => setHoveredRatingIdx(idx)}
                  onMouseLeave={() => setHoveredRatingIdx(null)}
                  className="cursor-pointer"
                >
                  <circle cx={p.x} cy={p.y} r="12" fill="transparent" />
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={active ? 5 : 3.4}
                    fill="var(--fc-bg-surface-solid)"
                    stroke="var(--fc-accent)"
                    strokeWidth="2.2"
                  />
                  <text
                    x={p.x}
                    y={height - 6}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fill={active ? 'var(--fc-accent)' : 'var(--fc-text-muted)'}
                  >
                    {p.date}
                  </text>
                </g>
              );
            })}
          </svg>
        </SurfaceCard>

        <SurfaceCard as="section" className="p-5 lg:col-span-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-[15px] font-semibold">
                Daily Activity Heatmap (12 Weeks · Sample)
              </h2>
              <p className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                {hoveredDay
                  ? `${hoveredDay.date}: ${hoveredDay.count} sample submissions`
                  : 'Hover a cell to inspect daily activity'}
              </p>
            </div>
            <div className="flex items-center gap-1 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
              <span>Less</span>
              {[0, 1, 2, 4, 6].map((c) => (
                <span
                  key={c}
                  className="inline-block h-2.5 w-2.5 rounded-[2px]"
                  style={getHeatmapStyle(c)}
                />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="grid grid-flow-col grid-rows-7 gap-1.5 overflow-x-auto py-2">
            {SAMPLE_HEATMAP_DAYS.map((day) => (
              <button
                key={day.date}
                type="button"
                aria-label={`${day.date}: ${day.count} submissions`}
                onMouseEnter={() => setHoveredDay(day)}
                onFocus={() => setHoveredDay(day)}
                onMouseLeave={() => setHoveredDay(null)}
                className="h-3.5 w-3.5 rounded-[3px] border border-white/5 transition-transform duration-150 hover:scale-125"
                style={getHeatmapStyle(day.count)}
              />
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 border-t pt-3 sm:grid-cols-4" style={{ borderColor: 'var(--fc-border)' }}>
            {solvedByTier.map((tier) => (
              <div key={tier.label}>
                <p className="font-mono text-[10px]" style={{ color: tier.color }}>
                  {tier.label.split(' ')[0]}
                </p>
                <p className="font-display text-[15px] font-semibold">
                  {tier.count}{' '}
                  <span className="text-[11px] font-normal" style={{ color: 'var(--fc-text-muted)' }}>
                    solved
                  </span>
                </p>
              </div>
            ))}
          </div>
        </SurfaceCard>
      </div>

      {/* Topic-wise Progress + Recent Submissions */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <SurfaceCard as="section" className="p-5 lg:col-span-5">
          <h2 className="font-display mb-3.5 text-[15px] font-semibold">
            Topic-wise Progress (Sample)
          </h2>
          <div className="flex flex-col gap-3">
            {SAMPLE_TOPIC_STATS.map((item) => {
              const pct = Math.round((item.solved / item.total) * 100);
              return (
                <div key={item.topic}>
                  <div className="mb-1.5 flex items-center justify-between text-[12px]">
                    <span className="font-medium">{item.topic}</span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      {item.solved}/{item.total} ({pct}%)
                    </span>
                  </div>
                  <ProgressBar value={pct} />
                </div>
              );
            })}
          </div>
        </SurfaceCard>

        <SurfaceCard as="section" interactive={false} className="overflow-hidden lg:col-span-7">
          <div className="border-b px-5 py-3.5" style={{ borderColor: 'var(--fc-border)' }}>
            <h2 className="font-display text-[15px] font-semibold">
              Recent Submissions (Sample)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr
                  className="border-b font-mono text-[9px] tracking-[1px] uppercase"
                  style={{
                    borderColor: 'var(--fc-border)',
                    backgroundColor: 'rgba(255, 255, 255, 0.015)',
                    color: 'var(--fc-text-muted)',
                  }}
                >
                  <th className="px-4 py-2.5">PROBLEM</th>
                  <th className="px-3 py-2.5">LANGUAGE</th>
                  <th className="px-3 py-2.5">VERDICT</th>
                  <th className="px-3 py-2.5 text-right">TIME</th>
                  <th className="px-4 py-2.5 text-right">WHEN</th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE_SUBMISSIONS.map((sub) => {
                  const ok = sub.verdict === 'OK';
                  return (
                    <tr
                      key={sub.id}
                      className="border-b transition-colors last:border-b-0"
                      style={{ borderColor: 'var(--fc-border)' }}
                    >
                      <td className="px-4 py-3 font-medium">
                        <Link
                          to={`/workspace/${sub.problemId}`}
                          className="fc-focus rounded hover:text-[var(--fc-accent)]"
                        >
                          <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                            {sub.problemId}
                          </span>{' '}
                          {sub.problemName}
                        </Link>
                      </td>
                      <td className="px-3 py-3 text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                        {sub.language}
                      </td>
                      <td
                        className="px-3 py-3 font-mono text-[11px] font-semibold"
                        style={{ color: ok ? 'var(--fc-success)' : 'var(--fc-danger)' }}
                      >
                        {sub.verdict}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                        {sub.timeMs} ms
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                        {sub.timestamp}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </SurfaceCard>
      </div>
    </div>
  );
}
