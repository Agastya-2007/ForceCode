import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  CheckCircle2,
  Database,
  ExternalLink,
  Flame,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  UserX,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { useOptionalAuth } from '../../hooks/useAuth';
import { getRatingColor, RatingBadge } from '../../components/RatingBadge';
import { getCodeforcesSubmissionUrl } from '../../services/submissionStore';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { Button } from '../../components/ui/Button';
import { ProgressBar } from '../../components/ui/ProgressBar';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';
import { AnimatedCounter } from '../../components/AnimatedCounter';
import { RecommendationsPanel } from './RecommendationsPanel';
import { GamificationPanel } from './GamificationPanel';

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

function getRankColor(rank: string | null | undefined): string {
  const r = (rank ?? '').toLowerCase();
  if (r.includes('pupil')) return '#59bd8c';
  if (r.includes('specialist')) return '#61b9d1';
  if (r.includes('expert')) return '#85a9ed';
  if (r.includes('candidate')) return '#c084fc';
  if (r.includes('master') || r.includes('grandmaster')) return '#ff9a36';
  return '#a6abb5';
}

function formatSyncTimestamp(iso: string | null | undefined): string {
  if (!iso) return 'Never';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatUnixDate(seconds: number): string {
  return new Date(seconds * 1000).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: '2-digit',
  });
}

function formatUnixDateTime(seconds: number): string {
  return new Date(seconds * 1000).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function DashboardPage() {
  const {
    activeHandle,
    dashboard,
    loading,
    syncing,
    error,
    syncAndSelectHandle,
    disconnectHandle,
  } = useActiveHandle();
  const {
    session,
    authenticated,
    oidcConfigured,
    justVerifiedAuth,
    authNotice,
    dismissAuthNotice,
    hasPendingMigration,
    openMigrationModal,
    logout,
  } = useOptionalAuth();

  const [handleInput, setHandleInput] = useState(activeHandle);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [hoveredRatingIdx, setHoveredRatingIdx] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<{
    date: string;
    submissions: number;
    accepted: number;
  } | null>(null);
  const [showAllTopics, setShowAllTopics] = useState(false);
  const autoSyncedVerifiedRef = useRef(false);

  useEffect(() => {
    setHandleInput(activeHandle);
  }, [activeHandle]);

  useEffect(() => {
    if (
      !autoSyncedVerifiedRef.current &&
      justVerifiedAuth &&
      authenticated &&
      session?.account?.handle &&
      !activeHandle
    ) {
      autoSyncedVerifiedRef.current = true;
      syncAndSelectHandle(session.account.handle, true).catch(() => {});
    }
  }, [activeHandle, authenticated, justVerifiedAuth, session, syncAndSelectHandle]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!handleInput.trim() || syncing) return;
    setSyncNotice(null);
    try {
      const res = await syncAndSelectHandle(handleInput.trim(), true);
      setSyncNotice(
        `Synced ${res.profile.handle}: ${res.summary.total_submissions} submissions, ${res.summary.total_solved} solved.`,
      );
    } catch {
      // Error displayed cleanly from context
    }
  };

  const handleIncrementalSync = async (incremental: boolean) => {
    if (!activeHandle || syncing) return;
    setSyncNotice(null);
    try {
      const res = await syncAndSelectHandle(activeHandle, incremental);
      setSyncNotice(
        `${incremental ? 'Incremental' : 'Full'} sync complete for ${res.profile.handle} (${res.summary.total_submissions} cached submissions).`,
      );
    } catch {
      // Error displayed cleanly from context
    }
  };

  const profile = dashboard?.profile ?? null;
  const summary = dashboard?.summary ?? null;
  const ratingHistory = dashboard?.rating_history ?? [];
  const heatmap = dashboard?.heatmap ?? [];
  const topicStats = dashboard?.topic_stats ?? [];
  const difficultyStats = dashboard?.difficulty_stats ?? [];
  const recentSubmissions = dashboard?.recent_submissions ?? [];

  // Rating chart geometry
  const width = 480;
  const height = 165;
  const ratingValues = ratingHistory.map((r) => r.new_rating);
  const minRating = ratingValues.length > 0 ? Math.min(...ratingValues) - 60 : 800;
  const maxRating = ratingValues.length > 0 ? Math.max(...ratingValues) + 60 : 1600;
  const ratingSpan = Math.max(1, maxRating - minRating);

  const points = ratingHistory.map((pt, idx) => {
    const x =
      ratingHistory.length === 1
        ? width / 2
        : 24 + (idx / (ratingHistory.length - 1)) * (width - 48);
    const y = height - 28 - ((pt.new_rating - minRating) / ratingSpan) * (height - 48);
    return { x, y, ...pt };
  });

  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(' ');
  const areaPoints =
    points.length > 1
      ? `24,${height - 28} ${polylinePoints} ${width - 24},${height - 28}`
      : '';
  const activePoint =
    points.length > 0
      ? hoveredRatingIdx !== null
        ? points[hoveredRatingIdx]
        : points[points.length - 1]
      : null;

  const maxTopicTotal = Math.max(
    1,
    ...topicStats.map((t) => t.solved + t.attempted),
  );
  const visibleTopics = showAllTopics ? topicStats : topicStats.slice(0, 8);
  const maxDiffCount = Math.max(
    1,
    ...difficultyStats.map((d) => d.solved + d.attempted),
  );

  const verifiedAccount = authenticated ? session?.account ?? null : null;
  const isViewingVerifiedOwnAccount = Boolean(
    verifiedAccount &&
      profile &&
      verifiedAccount.handle.toLowerCase() === profile.handle.toLowerCase(),
  );

  return (
    <div className="mx-auto flex w-full max-w-[1330px] flex-col gap-4 px-4 pt-5 pb-9 sm:px-6 lg:px-[42px]">
      {/* Page Title */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            REAL CODEFORCES TELEMETRY
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Performance Dashboard
          </h1>
        </div>
        <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
          {profile
            ? isViewingVerifiedOwnAccount
              ? `VERIFIED OIDC / ${profile.handle.toUpperCase()}`
              : `PUBLIC LOOKUP / ${profile.handle.toUpperCase()}`
            : 'NO HANDLE CONNECTED'}
        </span>
      </div>

      {/* Auth Callback Notice / Error */}
      {authNotice && (
        <div
          role={authNotice.type === 'error' ? 'alert' : 'status'}
          className="flex items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2.5 text-[12px]"
          style={{
            backgroundColor:
              authNotice.type === 'error'
                ? 'rgba(239, 83, 80, 0.08)'
                : 'rgba(62, 207, 142, 0.08)',
            borderColor:
              authNotice.type === 'error'
                ? 'rgba(239, 83, 80, 0.35)'
                : 'rgba(62, 207, 142, 0.35)',
            color: 'var(--fc-text-primary)',
          }}
        >
          <div className="flex items-center gap-2">
            {authNotice.type === 'error' ? (
              <AlertTriangle size={14} style={{ color: 'var(--fc-danger)' }} />
            ) : (
              <ShieldCheck size={14} style={{ color: '#3ecf8e' }} />
            )}
            <span>{authNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={dismissAuthNotice}
            aria-label="Dismiss authentication notice"
            className="rounded p-1 hover:bg-white/5"
            style={{ color: 'var(--fc-text-muted)' }}
          >
            <X size={13} />
          </button>
        </div>
      )}

      {/* Official Codeforces OIDC Authentication Card */}
      <SurfaceCard as="section" className="p-4">
        {verifiedAccount ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              {verifiedAccount.avatar ? (
                <img
                  src={verifiedAccount.avatar}
                  alt={`${verifiedAccount.handle} verified avatar`}
                  className="h-12 w-12 rounded-[10px] border object-cover"
                  style={{ borderColor: 'rgba(62, 207, 142, 0.4)' }}
                />
              ) : (
                <div
                  className="font-display grid h-12 w-12 place-items-center rounded-[10px] border text-[18px] font-bold uppercase"
                  style={{
                    backgroundColor: 'rgba(62, 207, 142, 0.12)',
                    borderColor: 'rgba(62, 207, 142, 0.4)',
                    color: '#3ecf8e',
                  }}
                >
                  {verifiedAccount.handle[0]}
                </div>
              )}

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display text-[17px] font-bold" style={{ color: 'var(--fc-text-primary)' }}>
                    {verifiedAccount.handle}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'rgba(62, 207, 142, 0.12)',
                      borderColor: 'rgba(62, 207, 142, 0.35)',
                      color: '#3ecf8e',
                    }}
                  >
                    <ShieldCheck size={11} />
                    Verified OIDC Account
                  </span>
                  {verifiedAccount.rank && (
                    <span
                      className="rounded border px-2 py-0.5 font-mono text-[10px] capitalize"
                      style={{
                        color: getRankColor(verifiedAccount.rank),
                        borderColor: `color-mix(in srgb, ${getRankColor(verifiedAccount.rank)} 45%, transparent)`,
                      }}
                    >
                      {verifiedAccount.rank}
                    </span>
                  )}
                  <span className="font-mono text-[11px]" style={{ color: 'var(--fc-accent)' }}>
                    Rating: {verifiedAccount.rating ?? 'Unrated'}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
                  Your notes, bookmarks, custom lists, revision queue, run history, and editor drafts
                  are isolated under your verified Codeforces identity.{' '}
                  <span style={{ color: 'var(--fc-text-muted)' }}>
                    Official solution submissions remain disabled until Phase 9 (OIDC verifies identity only).
                  </span>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeHandle.toLowerCase() !== verifiedAccount.handle.toLowerCase() && (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={syncing}
                  onClick={() => syncAndSelectHandle(verifiedAccount.handle, true).catch(() => {})}
                >
                  <RefreshCw size={12} />
                  <span>Sync My Stats ({verifiedAccount.handle})</span>
                </Button>
              )}
              {hasPendingMigration && (
                <Button variant="secondary" size="sm" onClick={openMigrationModal}>
                  <Database size={12} />
                  <span>Migrate Local Data</span>
                </Button>
              )}
              <Button variant="ghost" size="sm" onClick={() => logout()}>
                <LogOut size={12} />
                <span>Sign out</span>
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="max-w-2xl">
              <div className="flex items-center gap-2">
                <ShieldCheck size={15} style={{ color: 'var(--fc-accent)' }} />
                <span className="font-heading text-[14px] font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                  Official Codeforces Authentication (OpenID Connect)
                </span>
              </div>
              <p className="mt-1 text-[12px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                Sign in directly through Codeforces to verify account ownership and isolate your
                personal notes, bookmarks, custom lists, revision schedule, and code drafts. ForceCode
                never sees your Codeforces password or browser cookies.
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <a
                href="/api/auth/codeforces/login?next=/dashboard"
                className="fc-focus inline-flex items-center gap-2 rounded-[9px] border px-4 py-2 text-[12.5px] font-semibold transition-all duration-150 hover:brightness-110"
                style={{
                  background: 'linear-gradient(135deg, #ff9a36, #f47919)',
                  borderColor: 'rgba(255, 219, 159, 0.35)',
                  color: '#08090b',
                  boxShadow: '0 6px 20px rgba(255, 154, 54, 0.22)',
                }}
              >
                <LogIn size={14} />
                <span>Sign in with Codeforces</span>
              </a>
              {!oidcConfigured && (
                <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                  Configure backend/.env
                </span>
              )}
            </div>
          </div>
        )}
      </SurfaceCard>

      {/* Public Lookup vs Verified OIDC Notice */}
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2 text-[12px]"
        style={{
          background: 'linear-gradient(120deg, rgba(255, 154, 54, 0.06), rgba(255, 255, 255, 0.015))',
          borderColor: 'var(--fc-accent-border)',
          color: 'var(--fc-text-secondary)',
        }}
      >
        <div className="flex items-center gap-2">
          <ShieldAlert size={14} style={{ color: 'var(--fc-accent)' }} className="shrink-0" />
          <span>
            <strong style={{ color: 'var(--fc-text-primary)' }}>
              Public Handle Lookup (Unverified):
            </strong>{' '}
            Inspect any Codeforces user&apos;s public profile, rating history, and submissions via the
            official API without proving ownership or exposing private workspace data.
          </span>
        </div>
        <span
          className="inline-flex items-center gap-1 rounded border px-2 py-0.5 font-mono text-[10px]"
          style={{
            borderColor: isViewingVerifiedOwnAccount ? 'rgba(62, 207, 142, 0.35)' : 'var(--fc-border)',
            color: isViewingVerifiedOwnAccount ? '#3ecf8e' : 'var(--fc-text-muted)',
          }}
        >
          <Lock size={10} />{' '}
          {isViewingVerifiedOwnAccount ? 'Verified OIDC' : 'Unverified Lookup'}
        </span>
      </div>

      {/* Handle Search & Sync Controls */}
      <SurfaceCard as="section" interactive={false} className="p-4">
        <form onSubmit={handleSubmit} className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2">
            <div
              className="flex min-w-[220px] flex-1 items-center gap-2 rounded-[7px] border px-3 py-1.5 sm:max-w-xs"
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.03)',
                borderColor: 'var(--fc-border)',
              }}
            >
              <Search size={13} style={{ color: 'var(--fc-text-muted)' }} aria-hidden="true" />
              <input
                type="text"
                value={handleInput}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="Enter Codeforces handle (e.g. Agastya_Agarwal)"
                aria-label="Codeforces handle"
                className="w-full bg-transparent font-mono text-[12px] outline-none placeholder:text-[var(--fc-text-muted)]"
                style={{ color: 'var(--fc-text-primary)' }}
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              loading={syncing}
              disabled={!handleInput.trim() || syncing}
            >
              <RefreshCw size={12} />
              <span>{syncing ? 'Syncing...' : 'Connect & Sync'}</span>
            </Button>
          </div>

          {activeHandle && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={syncing}
                disabled={syncing}
                onClick={() => handleIncrementalSync(true)}
              >
                <RefreshCw size={11} />
                <span>Incremental Sync</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={syncing}
                onClick={() => handleIncrementalSync(false)}
              >
                <span>Full Resync</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={syncing}
                onClick={disconnectHandle}
                aria-label="Disconnect handle"
              >
                <UserX size={12} />
                <span>Clear</span>
              </Button>
            </div>
          )}
        </form>

        {syncNotice && (
          <p className="mt-2.5 font-mono text-[11px]" style={{ color: 'var(--fc-success)' }}>
            {syncNotice}
          </p>
        )}
        {error && (
          <div
            role="alert"
            className="mt-2.5 flex items-center gap-2 rounded-[7px] border px-3 py-2 text-[12px]"
            style={{
              backgroundColor: 'rgba(239, 83, 80, 0.08)',
              borderColor: 'rgba(239, 83, 80, 0.35)',
              color: 'var(--fc-text-primary)',
            }}
          >
            <AlertTriangle size={14} style={{ color: 'var(--fc-danger)' }} />
            <span>{error}</span>
          </div>
        )}
      </SurfaceCard>

      {/* Main Dashboard Body */}
      {loading && !dashboard ? (
        <SurfaceCard interactive={false}>
          <LoadingSkeleton rows={6} />
        </SurfaceCard>
      ) : !dashboard || !profile || !summary ? (
        <SurfaceCard interactive={false}>
          <EmptyState
            title="No Codeforces Handle Synced Yet"
            description="Enter any public Codeforces handle above (for example, Agastya_Agarwal) and click Connect & Sync to import real rating history, solved problems, heatmaps, and submission analytics."
          />
        </SurfaceCard>
      ) : (
        <>
          {/* Profile Overview Card */}
          <SurfaceCard as="section" className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                {profile.avatar ? (
                  <img
                    src={profile.avatar}
                    alt={`${profile.handle} avatar`}
                    className="h-14 w-14 rounded-[12px] border object-cover"
                    style={{ borderColor: 'var(--fc-accent-border)' }}
                  />
                ) : (
                  <div
                    className="font-display grid h-14 w-14 place-items-center rounded-[12px] border text-[20px] font-bold uppercase"
                    style={{
                      backgroundColor: 'var(--fc-accent-soft)',
                      borderColor: 'var(--fc-accent-border)',
                      color: 'var(--fc-accent)',
                    }}
                  >
                    {profile.handle[0]}
                  </div>
                )}

                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="font-display text-[20px] font-bold tracking-tight">
                      {profile.handle}
                    </h2>
                    {profile.rank && (
                      <span
                        className="rounded-[4px] border px-2 py-0.5 font-mono text-[10px] font-semibold capitalize"
                        style={{
                          color: getRankColor(profile.rank),
                          borderColor: `color-mix(in srgb, ${getRankColor(profile.rank)} 50%, transparent)`,
                          backgroundColor: `color-mix(in srgb, ${getRankColor(profile.rank)} 10%, transparent)`,
                        }}
                      >
                        {profile.rank}
                      </span>
                    )}
                    <a
                      href={`https://codeforces.com/profile/${encodeURIComponent(profile.handle)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="fc-focus inline-flex items-center gap-1 font-mono text-[10px] hover:text-[var(--fc-accent)]"
                      style={{ color: 'var(--fc-text-muted)' }}
                    >
                      <span>CF Profile</span>
                      <ExternalLink size={10} />
                    </a>
                  </div>

                  <p className="mt-1 text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    Rating{' '}
                    <span
                      className="font-mono font-semibold"
                      style={{
                        color:
                          profile.rating !== null
                            ? getRatingColor(profile.rating)
                            : 'var(--fc-text-muted)',
                      }}
                    >
                      {profile.rating ?? 'Unrated'}
                    </span>{' '}
                    · Max{' '}
                    <span className="font-mono font-semibold" style={{ color: 'var(--fc-text-primary)' }}>
                      {profile.max_rating ?? '—'}
                    </span>
                    {profile.max_rank ? ` (${profile.max_rank})` : ''}
                    {profile.organization ? ` · ${profile.organization}` : ''}
                  </p>
                </div>
              </div>

              <div className="text-right font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                <div>Last synced: {formatSyncTimestamp(profile.last_synced_at)}</div>
                <div className="mt-0.5">{summary.contests_count} rated contests</div>
              </div>
            </div>
          </SurfaceCard>

          {/* KPI Strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: 'PROBLEMS SOLVED (PUBLIC API)',
                value: <AnimatedCounter value={summary.total_solved} />,
                sub: `${summary.total_attempted} attempted · excludes private groups/mashups`,
                icon: CheckCircle2,
              },
              {
                label: 'TOTAL SUBMISSIONS',
                value: <AnimatedCounter value={summary.total_submissions} />,
                sub: `${summary.accepted_submissions} accepted (OK)`,
                icon: Activity,
              },
              {
                label: 'ACCEPTANCE RATE',
                value: `${summary.acceptance_rate}%`,
                sub: 'Accepted / total submissions',
                icon: Award,
              },
              {
                label: 'ACTIVITY STREAK',
                value: `${summary.current_streak_days}d`,
                sub: `Longest streak: ${summary.longest_streak_days}d`,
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

          {/* Rating History Chart + 365-Day Activity Heatmap */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
            <SurfaceCard as="section" className="p-5 lg:col-span-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display flex items-center gap-1.5 text-[15px] font-semibold">
                    <TrendingUp size={15} style={{ color: 'var(--fc-accent)' }} />
                    <span>Rating History</span>
                  </h2>
                  {activePoint ? (
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      {activePoint.contest_name} ({formatUnixDate(activePoint.rating_update_time_seconds)}) ·{' '}
                      <strong style={{ color: 'var(--fc-accent)' }}>{activePoint.new_rating}</strong>{' '}
                      ({activePoint.new_rating >= activePoint.old_rating ? '+' : ''}
                      {activePoint.new_rating - activePoint.old_rating})
                    </p>
                  ) : (
                    <p className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                      No rated contests recorded yet
                    </p>
                  )}
                </div>
                <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                  {ratingHistory.length} CONTESTS
                </span>
              </div>

              {points.length === 0 ? (
                <div
                  className="flex h-40 items-center justify-center rounded-[8px] border font-mono text-[12px]"
                  style={{ borderColor: 'var(--fc-border)', color: 'var(--fc-text-muted)' }}
                >
                  This handle has no rated Codeforces contests yet.
                </div>
              ) : (
                <svg
                  viewBox={`0 0 ${width} ${height}`}
                  className="h-44 w-full overflow-visible"
                  role="img"
                  aria-label="Codeforces rating history chart"
                >
                  <defs>
                    <linearGradient id="fcRealRatingFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ff9a36" stopOpacity="0.32" />
                      <stop offset="100%" stopColor="#ff9a36" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  {areaPoints && <polygon points={areaPoints} fill="url(#fcRealRatingFill)" />}
                  {points.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="var(--fc-accent)"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={polylinePoints}
                    />
                  )}
                  {points.map((p, idx) => {
                    const active = hoveredRatingIdx === idx;
                    return (
                      <g
                        key={p.contest_id}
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
                      </g>
                    );
                  })}
                </svg>
              )}
            </SurfaceCard>

            <SurfaceCard as="section" className="p-5 lg:col-span-6">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-[15px] font-semibold">
                    Daily Activity Heatmap (365 Days · UTC)
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                    {hoveredDay
                      ? `${hoveredDay.date}: ${hoveredDay.submissions} submissions (${hoveredDay.accepted} AC)`
                      : 'Hover or focus a cell to inspect daily activity'}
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

              <div className="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto py-2">
                {heatmap.map((day) => (
                  <button
                    key={day.date}
                    type="button"
                    aria-label={`${day.date}: ${day.submissions} submissions`}
                    onMouseEnter={() => setHoveredDay(day)}
                    onFocus={() => setHoveredDay(day)}
                    onMouseLeave={() => setHoveredDay(null)}
                    className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-white/5 transition-transform duration-150 hover:scale-125"
                    style={getHeatmapStyle(day.submissions)}
                  />
                ))}
              </div>

              {/* Difficulty Breakdown */}
              <div
                className="mt-3 border-t pt-3"
                style={{ borderColor: 'var(--fc-border)' }}
              >
                <p
                  className="mb-2 font-mono text-[10px] font-semibold tracking-[1px] uppercase"
                  style={{ color: 'var(--fc-text-muted)' }}
                >
                  Solved &amp; Attempted by Difficulty Tier
                </p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {difficultyStats.map((d) => (
                    <div key={d.label} className="rounded-[6px] border px-2.5 py-1.5" style={{ borderColor: 'var(--fc-border)' }}>
                      <p className="font-mono text-[10px]" style={{ color: 'var(--fc-text-secondary)' }}>
                        {d.label}
                      </p>
                      <p className="font-display mt-0.5 text-[15px] font-semibold">
                        {d.solved}{' '}
                        <span className="font-mono text-[10px] font-normal" style={{ color: 'var(--fc-text-muted)' }}>
                          AC · {d.attempted} try
                        </span>
                      </p>
                      <div className="mt-1 h-1 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'rgba(255,255,255,0.06)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.round(((d.solved + d.attempted) / maxDiffCount) * 100)}%`,
                            backgroundColor: 'var(--fc-accent)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </SurfaceCard>
          </div>

          {/* Topic-wise Progress & Recent Submissions */}
          <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
            <SurfaceCard as="section" className="p-5 lg:col-span-5">
              <div className="mb-3.5 flex items-center justify-between">
                <h2 className="font-display text-[15px] font-semibold">
                  Topic-wise Analytics ({topicStats.length})
                </h2>
                {topicStats.length > 8 && (
                  <button
                    type="button"
                    onClick={() => setShowAllTopics((v) => !v)}
                    className="cursor-pointer font-mono text-[10px] hover:text-[var(--fc-accent)]"
                    style={{ color: 'var(--fc-text-secondary)' }}
                  >
                    {showAllTopics ? 'Top 8' : `Show all (${topicStats.length})`}
                  </button>
                )}
              </div>

              {topicStats.length === 0 ? (
                <p className="text-[12px]" style={{ color: 'var(--fc-text-muted)' }}>
                  No topic data available yet.
                </p>
              ) : (
                <div className="flex max-h-[360px] flex-col gap-3 overflow-y-auto pr-1">
                  {visibleTopics.map((item) => {
                    const pct = Math.round(((item.solved + item.attempted) / maxTopicTotal) * 100);
                    return (
                      <div key={item.tag}>
                        <div className="mb-1 flex items-center justify-between text-[12px]">
                          <span className="font-medium capitalize">{item.tag}</span>
                          <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                            {item.solved} solved · {item.attempted} trying
                          </span>
                        </div>
                        <ProgressBar value={pct} />
                      </div>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>

            <SurfaceCard as="section" interactive={false} className="overflow-hidden lg:col-span-7">
              <div
                className="flex items-center justify-between border-b px-5 py-3.5"
                style={{ borderColor: 'var(--fc-border)' }}
              >
                <h2 className="font-display text-[15px] font-semibold">
                  Recent Submissions ({recentSubmissions.length})
                </h2>
                <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                  OFFICIAL CF HISTORY
                </span>
              </div>

              {recentSubmissions.length === 0 ? (
                <div className="p-6 text-center text-[12px]" style={{ color: 'var(--fc-text-muted)' }}>
                  No submissions recorded for this handle.
                </div>
              ) : (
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
                        <th className="px-3 py-2.5">RATING</th>
                        <th className="px-3 py-2.5">VERDICT</th>
                        <th className="px-3 py-2.5 text-right">TIME</th>
                        <th className="px-4 py-2.5 text-right">WHEN</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentSubmissions.map((sub) => {
                        const ok = sub.verdict === 'OK';
                        return (
                          <tr
                            key={sub.submission_id}
                            className="border-b transition-colors last:border-b-0"
                            style={{ borderColor: 'var(--fc-border)' }}
                          >
                            <td className="px-4 py-2.5 font-medium">
                              <Link
                                to={`/workspace/${sub.problem_id}?submission=${sub.submission_id}`}
                                className="fc-focus rounded hover:text-[var(--fc-accent)]"
                                title="Inspect submission details or import official source in Workspace"
                              >
                                <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-muted)' }}>
                                  {sub.problem_id}
                                </span>{' '}
                                {sub.problem_name}
                              </Link>
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                                <span>{sub.programming_language} ·</span>
                                <Link
                                  to={`/workspace/${sub.problem_id}?submission=${sub.submission_id}`}
                                  className="underline hover:text-[var(--fc-accent)]"
                                >
                                  Inspect #{sub.submission_id}
                                </Link>
                                <span>·</span>
                                <a
                                  href={getCodeforcesSubmissionUrl(sub.contest_id, sub.submission_id)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="underline hover:text-[var(--fc-accent)]"
                                >
                                  CF
                                </a>
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <RatingBadge rating={sub.problem_rating} />
                            </td>
                            <td
                              className="px-3 py-2.5 font-mono text-[11px] font-semibold"
                              style={{ color: ok ? 'var(--fc-success)' : 'var(--fc-danger)' }}
                            >
                              {sub.verdict ?? 'PENDING'}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
                              {sub.time_consumed_millis ?? 0} ms
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                              {formatUnixDateTime(sub.creation_time_seconds)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </SurfaceCard>
          </div>

          <GamificationPanel
            recentSubmissions={recentSubmissions}
            syncKey={dashboard.profile.last_synced_at ?? summary.total_submissions}
          />

          <RecommendationsPanel activeHandle={dashboard.profile.handle} />
        </>
      )}
    </div>
  );
}
