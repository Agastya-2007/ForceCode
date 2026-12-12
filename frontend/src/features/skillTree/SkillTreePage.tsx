import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  GitBranch,
  Maximize2,
  RotateCcw,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getSkillTree } from '../../api/client';
import { useActiveHandle } from '../../hooks/useActiveHandle';
import { useOptionalAuth } from '../../hooks/useAuth';
import { ApiSkillNode, ApiSkillTreeResponse } from '../../types';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { Button } from '../../components/ui/Button';
import { RatingBadge } from '../../components/RatingBadge';
import { EmptyState, LoadingSkeleton } from '../../components/ui/EmptyState';

function stageBadgeColors(stage: ApiSkillNode['stage_label']): {
  bg: string;
  border: string;
  color: string;
} {
  if (stage === 'Practiced') {
    return {
      bg: 'rgba(88, 185, 138, 0.14)',
      border: 'rgba(88, 185, 138, 0.36)',
      color: 'var(--fc-success)',
    };
  }
  if (stage === 'Exploring') {
    return {
      bg: 'var(--fc-accent-soft)',
      border: 'var(--fc-accent-border)',
      color: 'var(--fc-accent-light)',
    };
  }
  return {
    bg: 'rgba(255, 255, 255, 0.03)',
    border: 'var(--fc-border)',
    color: 'var(--fc-text-muted)',
  };
}

export function SkillTreePage() {
  const { activeHandle } = useActiveHandle();
  const { authenticated, session } = useOptionalAuth();
  const effectiveHandle = activeHandle || (authenticated ? session?.account?.handle ?? '' : '');

  const [data, setData] = useState<ApiSkillTreeResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string>('implementation');

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; startX: number; startY: number; origX: number; origY: number }>({
    active: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getSkillTree(effectiveHandle || null, controller.signal)
      .then((res) => {
        setData(res);
        if (res.nodes.length > 0 && !res.nodes.some((n) => n.id === selectedId)) {
          setSelectedId(res.nodes[0].id);
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load Skill Tree.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [effectiveHandle]);

  const nodesById = useMemo(() => {
    const map = new Map<string, ApiSkillNode>();
    for (const n of data?.nodes ?? []) map.set(n.id, n);
    return map;
  }, [data?.nodes]);

  const selectedNode = useMemo(
    () => (selectedId ? nodesById.get(selectedId) ?? null : null) ?? data?.nodes[0] ?? null,
    [nodesById, selectedId, data?.nodes],
  );

  const edges = useMemo(() => {
    const out: { from: ApiSkillNode; to: ApiSkillNode; highlighted: boolean }[] = [];
    for (const n of data?.nodes ?? []) {
      for (const preId of n.prerequisites) {
        const pre = nodesById.get(preId);
        if (pre) {
          out.push({
            from: pre,
            to: n,
            highlighted: selectedNode?.id === n.id || selectedNode?.id === pre.id,
          });
        }
      }
    }
    return out;
  }, [data?.nodes, nodesById, selectedNode?.id]);

  return (
    <div className="fc-page-enter mx-auto flex w-full max-w-[1330px] flex-col gap-4 px-4 pt-5 pb-10 sm:px-6 lg:px-[42px]">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <span
            className="font-mono text-[10px] tracking-[2px] uppercase"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            STRUCTURED DSA PROGRESSION GRAPH
          </span>
          <h1 className="font-display mt-1 text-[26px] font-bold tracking-[-0.04em]">
            Interactive DSA Skill Tree
          </h1>
          <p className="mt-1 text-[12.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
            Explore 14 connected competitive programming topics, prerequisites, curated ladders, and
            recommended problems tailored from{' '}
            {data?.handle ? `@${data.handle}'s` : 'your connected'} practice history.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out skill tree"
          >
            <ZoomOut size={13} />
          </Button>
          <span className="font-mono text-[11px]" style={{ color: 'var(--fc-text-secondary)' }}>
            {Math.round(zoom * 100)}%
          </span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setZoom((z) => Math.min(1.5, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in skill tree"
          >
            <ZoomIn size={13} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset skill tree view"
          >
            <RotateCcw size={12} />
            <span>Reset</span>
          </Button>
        </div>
      </div>

      {/* Honest Disclaimer Banner */}
      <div
        role="note"
        className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border px-3.5 py-2 text-[11.5px]"
        style={{
          backgroundColor: 'rgba(255, 154, 54, 0.05)',
          borderColor: 'var(--fc-accent-border)',
          color: 'var(--fc-text-secondary)',
        }}
      >
        <span className="inline-flex items-center gap-2">
          <ShieldCheck size={14} style={{ color: 'var(--fc-accent)' }} />
          <span>
            {data?.disclaimer ??
              'Stage labels reflect logged Codeforces practice breadth and never claim complete topic mastery.'}
          </span>
        </span>
        {!data?.handle && (
          <Link
            to="/dashboard"
            className="font-mono text-[11px] font-medium underline"
            style={{ color: 'var(--fc-accent-light)' }}
          >
            Connect Handle on Dashboard
          </Link>
        )}
      </div>

      {loading ? (
        <SurfaceCard interactive={false} className="p-6">
          <LoadingSkeleton rows={6} />
        </SurfaceCard>
      ) : error ? (
        <SurfaceCard interactive={false} className="p-6">
          <EmptyState title="Unable to load Skill Tree" description={error} />
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Interactive Node Graph */}
          <SurfaceCard
            as="section"
            interactive={false}
            aria-label="DSA Topic Graph Canvas"
            className="relative min-h-[540px] overflow-hidden p-0 lg:col-span-8"
          >
            <div
              className="flex items-center justify-between border-b px-4 py-2 font-mono text-[10px]"
              style={{
                borderColor: 'var(--fc-border)',
                color: 'var(--fc-text-muted)',
              }}
            >
              <span className="inline-flex items-center gap-1.5">
                <GitBranch size={12} style={{ color: 'var(--fc-accent)' }} />
                DRAG CANVAS TO PAN · CLICK ANY TOPIC TO INSPECT
              </span>
              <span className="inline-flex items-center gap-1">
                <Maximize2 size={11} /> 14 TOPICS · 5 TIERS
              </span>
            </div>

            <div
              className="relative h-[500px] w-full cursor-grab overflow-hidden active:cursor-grabbing"
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).closest('button')) return;
                dragRef.current = {
                  active: true,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: pan.x,
                  origY: pan.y,
                };
              }}
              onMouseMove={(e) => {
                if (!dragRef.current.active) return;
                setPan({
                  x: dragRef.current.origX + (e.clientX - dragRef.current.startX),
                  y: dragRef.current.origY + (e.clientY - dragRef.current.startY),
                });
              }}
              onMouseUp={() => {
                dragRef.current.active = false;
              }}
              onMouseLeave={() => {
                dragRef.current.active = false;
              }}
            >
              <div
                className="relative h-full w-full transition-transform duration-100 ease-out"
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: 'center center',
                }}
              >
                {/* SVG Edges */}
                <svg
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  aria-hidden="true"
                >
                  {edges.map(({ from, to, highlighted }) => (
                    <path
                      key={`${from.id}->${to.id}`}
                      d={`M ${from.x} ${from.y + 3} C ${from.x} ${(from.y + to.y) / 2}, ${to.x} ${(from.y + to.y) / 2}, ${to.x} ${to.y - 3}`}
                      fill="none"
                      stroke={highlighted ? '#ff9a36' : 'rgba(255,255,255,0.14)'}
                      strokeWidth={highlighted ? 0.55 : 0.3}
                      strokeDasharray={highlighted ? undefined : '1 0.8'}
                    />
                  ))}
                </svg>

                {/* Skill Nodes */}
                {(data?.nodes ?? []).map((node) => {
                  const active = selectedNode?.id === node.id;
                  const badge = stageBadgeColors(node.stage_label);
                  return (
                    <button
                      key={node.id}
                      type="button"
                      onClick={() => setSelectedId(node.id)}
                      aria-pressed={active}
                      className="fc-focus absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-[11px] border px-2.5 py-2 text-left transition-all duration-150 hover:scale-[1.03]"
                      style={{
                        left: `${node.x}%`,
                        top: `${node.y}%`,
                        minWidth: '124px',
                        maxWidth: '154px',
                        backgroundColor: active ? 'var(--fc-bg-elevated)' : 'var(--fc-bg-panel)',
                        borderColor: active ? 'var(--fc-accent)' : badge.border,
                        boxShadow: active
                          ? '0 0 0 1px rgba(255,154,54,0.45), 0 10px 24px rgba(0,0,0,0.45)'
                          : 'var(--fc-shadow-card)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className="truncate text-[11.5px] font-semibold"
                          style={{ color: 'var(--fc-text-primary)' }}
                        >
                          {node.title}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-1 font-mono text-[9.5px]">
                        <span
                          className="rounded px-1.5 py-0.5"
                          style={{
                            backgroundColor: badge.bg,
                            color: badge.color,
                          }}
                        >
                          {node.stage_label}
                        </span>
                        <span style={{ color: 'var(--fc-text-muted)' }}>
                          {node.solved_count} AC
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </SurfaceCard>

          {/* Right Topic Inspector */}
          <SurfaceCard
            as="aside"
            aria-label="Topic inspector"
            className="flex flex-col gap-3.5 p-5 lg:col-span-4"
          >
            {selectedNode ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-[10px] uppercase" style={{ color: 'var(--fc-accent-light)' }}>
                      Tier {selectedNode.tier + 1} · {selectedNode.recommended_ratings[0]}–{selectedNode.recommended_ratings[1]}
                    </span>
                    <h2 className="font-display mt-0.5 text-[20px] font-bold">
                      {selectedNode.title}
                    </h2>
                  </div>
                  <span
                    className="rounded border px-2 py-0.5 font-mono text-[10px]"
                    style={{
                      backgroundColor: stageBadgeColors(selectedNode.stage_label).bg,
                      borderColor: stageBadgeColors(selectedNode.stage_label).border,
                      color: stageBadgeColors(selectedNode.stage_label).color,
                    }}
                  >
                    {selectedNode.stage_label}
                  </span>
                </div>

                <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--fc-text-secondary)' }}>
                  {selectedNode.summary}
                </p>

                <div
                  className="grid grid-cols-2 gap-2 rounded-[10px] border p-3"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.02)',
                    borderColor: 'var(--fc-border)',
                  }}
                >
                  <div>
                    <div className="font-mono text-[9.5px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                      Verified Solves
                    </div>
                    <div className="font-display mt-0.5 text-[22px] font-bold" style={{ color: 'var(--fc-success)' }}>
                      {selectedNode.solved_count}
                    </div>
                  </div>
                  <div>
                    <div className="font-mono text-[9.5px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                      Active Attempts
                    </div>
                    <div className="font-display mt-0.5 text-[22px] font-bold" style={{ color: 'var(--fc-accent)' }}>
                      {selectedNode.attempted_count}
                    </div>
                  </div>
                </div>

                {/* Prerequisites */}
                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                    Suggested Prerequisites
                  </div>
                  {selectedNode.prerequisites.length === 0 ? (
                    <span className="text-[11.5px]" style={{ color: 'var(--fc-text-secondary)' }}>
                      Foundational entry point — start here.
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedNode.prerequisites.map((preId) => {
                        const pre = nodesById.get(preId);
                        if (!pre) return null;
                        return (
                          <button
                            key={preId}
                            type="button"
                            onClick={() => setSelectedId(preId)}
                            className="fc-focus rounded border px-2 py-1 font-mono text-[11px] hover:border-[var(--fc-border-amber)]"
                            style={{
                              borderColor: 'var(--fc-border)',
                              color: 'var(--fc-text-primary)',
                            }}
                          >
                            {pre.title} ({pre.solved_count} AC)
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Linked Study Plans */}
                {selectedNode.study_plans.length > 0 && (
                  <div>
                    <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                      Curated Study Plans
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {selectedNode.study_plans.map((sp) => (
                        <Link
                          key={sp.id}
                          to={`/study-plans?plan=${encodeURIComponent(sp.id)}`}
                          className="fc-focus flex items-center justify-between rounded-[8px] border px-3 py-2 text-[12px] hover:border-[var(--fc-border-amber)]"
                          style={{
                            borderColor: 'var(--fc-border)',
                            backgroundColor: 'rgba(255,255,255,0.02)',
                          }}
                        >
                          <span className="inline-flex items-center gap-2 font-medium">
                            <BookOpen size={12} style={{ color: 'var(--fc-accent)' }} />
                            {sp.title}
                          </span>
                          <span className="font-mono text-[10px]" style={{ color: 'var(--fc-text-muted)' }}>
                            {sp.level}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Recommended Problems */}
                <div>
                  <div className="mb-1.5 font-mono text-[10px] uppercase" style={{ color: 'var(--fc-text-muted)' }}>
                    Recommended Practice Problems
                  </div>
                  {selectedNode.recommended_problems.length === 0 ? (
                    <span className="text-[11.5px]" style={{ color: 'var(--fc-text-muted)' }}>
                      Sync the Problem Bank to load topic recommendations.
                    </span>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {selectedNode.recommended_problems.map((p) => (
                        <Link
                          key={p.problem_id}
                          to={`/workspace/${p.problem_id}`}
                          className="fc-focus group flex items-center justify-between gap-2 rounded-[8px] border px-3 py-2 text-[12px] hover:border-[var(--fc-border-amber)]"
                          style={{
                            borderColor: 'var(--fc-border)',
                            backgroundColor: 'var(--fc-bg-editor)',
                          }}
                        >
                          <div className="min-w-0 flex-1 truncate">
                            <span className="font-mono text-[11px]" style={{ color: 'var(--fc-accent-light)' }}>
                              {p.problem_id}
                            </span>{' '}
                            <span style={{ color: 'var(--fc-text-primary)' }}>{p.name}</span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <RatingBadge rating={p.rating} />
                            <ArrowRight
                              size={12}
                              className="transition-transform group-hover:translate-x-0.5"
                              style={{ color: 'var(--fc-text-muted)' }}
                            />
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <EmptyState
                icon={<Compass size={20} />}
                title="Select a DSA Topic"
                description="Choose any node on the skill tree to explore prerequisites, plans, and recommended problems."
              />
            )}
          </SurfaceCard>
        </div>
      )}
    </div>
  );
}
