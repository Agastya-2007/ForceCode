import { Activity, Award, CheckCircle2, Flame, RefreshCw, TrendingUp } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  SAMPLE_HEATMAP_DAYS,
  SAMPLE_RATING_HISTORY,
  SAMPLE_SUBMISSIONS,
  SAMPLE_TOPIC_STATS,
  SAMPLE_USER,
} from '../../data/mockData';
import { SampleDataBanner } from '../../components/SampleDataBanner';

function getHeatmapColor(count: number): string {
  if (count === 0) return 'var(--fc-bg-elevated)';
  if (count === 1) return 'rgba(255, 161, 22, 0.25)';
  if (count <= 3) return 'rgba(255, 161, 22, 0.50)';
  if (count <= 5) return 'rgba(255, 161, 22, 0.75)';
  return '#ffa116';
}

export function DashboardPage() {
  const minRating = Math.min(...SAMPLE_RATING_HISTORY.map((r) => r.rating)) - 60;
  const maxRating = Math.max(...SAMPLE_RATING_HISTORY.map((r) => r.rating)) + 60;
  const width = 460;
  const height = 140;

  const points = SAMPLE_RATING_HISTORY.map((pt, idx) => {
    const x = 16 + (idx / (SAMPLE_RATING_HISTORY.length - 1)) * (width - 32);
    const y =
      height -
      20 -
      ((pt.rating - minRating) / (maxRating - minRating)) * (height - 40);
    return { x, y, ...pt };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPoints = `16,${height - 20} ${polylinePoints} ${width - 16},${height - 20}`;

  return (
    <div className="mx-auto flex max-w-[1440px] flex-col gap-3.5 px-4 py-4">
      <SampleDataBanner context="Dashboard metrics, rating chart, and activity heatmap show sample data. Live Codeforces sync & OIDC sign-in arrive in Phases 4 & 8." />

      {/* Compact Profile Header */}
      <section
        className="flex flex-wrap items-center justify-between gap-4 rounded-md border p-4"
        style={{
          backgroundColor: 'var(--fc-bg-surface)',
          borderColor: 'var(--fc-border)',
        }}
      >
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-12 w-12 items-center justify-center rounded-lg font-mono text-[18px] font-bold"
            style={{
              backgroundColor: 'var(--fc-accent-soft)',
              border: '1px solid var(--fc-accent-border)',
              color: 'var(--fc-accent)',
            }}
          >
            DC
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[16px] font-bold font-mono">{SAMPLE_USER.handle}</h1>
              <span
                className="rounded px-1.5 py-0.5 text-[11px] font-semibold"
                style={{
                  backgroundColor: 'rgba(6, 182, 212, 0.14)',
                  color: '#06b6d4',
                }}
              >
                {SAMPLE_USER.rank}
              </span>
            </div>
            <p className="mt-0.5 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
              Current Rating{' '}
              <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                {SAMPLE_USER.rating}
              </span>{' '}
              · Max{' '}
              <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                {SAMPLE_USER.maxRating} ({SAMPLE_USER.maxRank})
              </span>
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled
          title="Live Codeforces sync is enabled in Phase 4"
          className="inline-flex cursor-not-allowed items-center gap-1.5 rounded-md border px-3 py-1.5 text-[12px] font-medium opacity-70"
          style={{
            backgroundColor: 'var(--fc-bg-elevated)',
            borderColor: 'var(--fc-border)',
            color: 'var(--fc-text-secondary)',
          }}
        >
          <RefreshCw size={13} />
          <span>Sync with Codeforces (Phase 4)</span>
        </button>
      </section>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          {
            label: 'Total Solved',
            value: SAMPLE_USER.totalSolved,
            sub: 'Unique problems',
            icon: CheckCircle2,
          },
          {
            label: 'Total Submissions',
            value: SAMPLE_USER.totalSubmissions,
            sub: 'All verdicts',
            icon: Activity,
          },
          {
            label: 'Acceptance Rate',
            value: `${SAMPLE_USER.acceptanceRate}%`,
            sub: 'OK / total attempts',
            icon: Award,
          },
          {
            label: 'Active Streak',
            value: `${SAMPLE_USER.currentStreakDays}d`,
            sub: 'Consecutive days',
            icon: Flame,
          },
        ].map(({ label, value, sub, icon: Icon }) => (
          <div
            key={label}
            className="rounded-md border p-3.5"
            style={{
              backgroundColor: 'var(--fc-bg-surface)',
              borderColor: 'var(--fc-border)',
            }}
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider" style={{ color: 'var(--fc-text-muted)' }}>
                {label}
              </span>
              <Icon size={14} style={{ color: 'var(--fc-accent)' }} aria-hidden="true" />
            </div>
            <p className="mt-1 font-mono text-[20px] font-bold">{value}</p>
            <p className="text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              {sub}
            </p>
          </div>
        ))}
      </div>

      {/* Rating History + Heatmap */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* Rating Graph */}
        <section
          className="rounded-md border p-4 lg:col-span-6"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
              <TrendingUp size={14} style={{ color: 'var(--fc-accent)' }} />
              <span>Rating History (Sample)</span>
            </h2>
            <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
              8 contests
            </span>
          </div>

          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="h-36 w-full overflow-visible"
            role="img"
            aria-label="Sample rating history chart"
          >
            <defs>
              <linearGradient id="fcRatingFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffa116" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#ffa116" stopOpacity="0" />
              </linearGradient>
            </defs>
            <polygon points={areaPoints} fill="url(#fcRatingFill)" />
            <polyline
              fill="none"
              stroke="var(--fc-accent)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              points={polylinePoints}
            />
            {points.map((p) => (
              <g key={p.contestName}>
                <circle
                  cx={p.x}
                  cy={p.y}
                  r="3.2"
                  fill="var(--fc-bg-surface)"
                  stroke="var(--fc-accent)"
                  strokeWidth="2"
                />
                <text
                  x={p.x}
                  y={height - 4}
                  textAnchor="middle"
                  fontSize="10"
                  fill="var(--fc-text-muted)"
                >
                  {p.date}
                </text>
              </g>
            ))}
          </svg>
        </section>

        {/* Activity Heatmap */}
        <section
          className="rounded-md border p-4 lg:col-span-6"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[13px] font-semibold">Daily Activity Heatmap (12 Weeks · Sample)</h2>
            <div className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
              <span>Less</span>
              {[0, 1, 2, 4, 6].map((c) => (
                <span
                  key={c}
                  className="inline-block h-2.5 w-2.5 rounded-[2px]"
                  style={{ backgroundColor: getHeatmapColor(c) }}
                />
              ))}
              <span>More</span>
            </div>
          </div>

          <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto py-1">
            {SAMPLE_HEATMAP_DAYS.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.count} submissions (Sample)`}
                className="h-3.5 w-3.5 rounded-[2px] border border-black/10"
                style={{ backgroundColor: getHeatmapColor(day.count) }}
              />
            ))}
          </div>
        </section>
      </div>

      {/* Topic Progress & Recent Submissions */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <section
          className="rounded-md border p-4 lg:col-span-5"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <h2 className="mb-3 text-[13px] font-semibold">Topic-wise Progress (Sample)</h2>
          <div className="flex flex-col gap-2.5">
            {SAMPLE_TOPIC_STATS.map((item) => {
              const pct = Math.round((item.solved / item.total) * 100);
              return (
                <div key={item.topic}>
                  <div className="mb-1 flex items-center justify-between text-[12px]">
                    <span>{item.topic}</span>
                    <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      {item.solved}/{item.total} ({pct}%)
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
                </div>
              );
            })}
          </div>
        </section>

        <section
          className="rounded-md border p-4 lg:col-span-7"
          style={{
            backgroundColor: 'var(--fc-bg-surface)',
            borderColor: 'var(--fc-border)',
          }}
        >
          <h2 className="mb-3 text-[13px] font-semibold">Recent Submissions (Sample)</h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[12px]">
              <thead>
                <tr className="border-b" style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-muted)' }}>
                  <th className="py-1.5 pr-3">Problem</th>
                  <th className="py-1.5 pr-3">Language</th>
                  <th className="py-1.5 pr-3">Verdict</th>
                  <th className="py-1.5 pr-3 text-right">Time</th>
                  <th className="py-1.5 text-right">When</th>
                </tr>
              </thead>
              <tbody>
                {SAMPLE_SUBMISSIONS.map((sub) => {
                  const ok = sub.verdict === 'OK';
                  return (
                    <tr
                      key={sub.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--fc-border)' }}
                    >
                      <td className="py-2 pr-3 font-medium">
                        <Link to={`/workspace/${sub.problemId}`} className="hover:underline">
                          <span className="font-mono" style={{ color: 'var(--fc-text-secondary)' }}>
                            {sub.problemId}
                          </span>{' '}
                          {sub.problemName}
                        </Link>
                      </td>
                      <td className="py-2 pr-3" style={{ color: 'var(--fc-text-secondary)' }}>
                        {sub.language}
                      </td>
                      <td
                        className="py-2 pr-3 font-mono text-[11px] font-semibold"
                        style={{ color: ok ? 'var(--fc-success)' : 'var(--fc-danger)' }}
                      >
                        {sub.verdict}
                      </td>
                      <td className="py-2 pr-3 text-right font-mono" style={{ color: 'var(--fc-text-secondary)' }}>
                        {sub.timeMs} ms
                      </td>
                      <td className="py-2 text-right" style={{ color: 'var(--fc-text-muted)' }}>
                        {sub.timestamp}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
