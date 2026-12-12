import { useEffect } from 'react';

interface ObsidianBackgroundProps {
  subtle?: boolean;
}

export function ObsidianBackground({ subtle = false }: ObsidianBackgroundProps) {
  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
        : false;
    if (reducedMotion || subtle) {
      root.style.setProperty('--fc-x', '70vw');
      root.style.setProperty('--fc-y', '25vh');
      return;
    }

    let targetX = window.innerWidth * 0.7;
    let targetY = window.innerHeight * 0.25;
    let currentX = targetX;
    let currentY = targetY;
    let rafId = 0;

    const handlePointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
    };

    const tick = () => {
      if (!document.hidden) {
        currentX += (targetX - currentX) * 0.09;
        currentY += (targetY - currentY) * 0.09;
        root.style.setProperty('--fc-x', `${currentX.toFixed(1)}px`);
        root.style.setProperty('--fc-y', `${currentY.toFixed(1)}px`);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.cancelAnimationFrame(rafId);
    };
  }, [subtle]);

  return (
    <div aria-hidden="true">
      <div className="fc-bg-layer fc-ambient" />
      <div className="fc-bg-layer fc-grid" style={{ opacity: subtle ? 0.35 : 1 }} />
      <div className="fc-bg-layer fc-spot" style={{ opacity: subtle ? 0.45 : 1 }} />
      <div className="fc-bg-layer fc-noise" />
    </div>
  );
}
