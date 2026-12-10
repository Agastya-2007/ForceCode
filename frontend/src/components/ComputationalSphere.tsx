import { useEffect, useRef } from 'react';
import { ThemeMode } from '../types';

interface ComputationalSphereProps {
  theme: ThemeMode;
}

interface SpherePoint {
  x: number;
  y: number;
  z: number;
  X: number;
  Y: number;
  Z: number;
}

export function ComputationalSphere({ theme }: ComputationalSphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let mouseX = window.innerWidth * 0.7;
    let mouseY = window.innerHeight * 0.25;
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      if (!width || !height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(canvas);
    }
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    resize();

    const isLight = theme === 'light';
    const edgeRgb = isLight ? '217, 107, 22' : '255, 151, 65';
    const nodeRgb = isLight ? '217, 107, 22' : '255, 184, 109';
    const ringColor = isLight ? 'rgba(217, 107, 22, 0.22)' : 'rgba(255, 154, 54, 0.15)';

    const drawFrame = (timestamp: number) => {
      if (!width || !height) {
        if (!reducedMotion) {
          rafId = window.requestAnimationFrame(drawFrame);
        }
        return;
      }

      if (document.hidden && !reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      const time = reducedMotion ? 0 : timestamp * 0.00018;
      const cx = width * 0.59;
      const cy = height * 0.49;
      const radius = Math.min(width * 0.34, height * 0.43);
      const rect = canvas.getBoundingClientRect();
      const px = reducedMotion ? 0 : (mouseX - rect.left - cx) * 0.013;
      const py = reducedMotion ? 0 : (mouseY - rect.top - cy) * 0.013;

      const points: SpherePoint[] = [];
      const count = 88;
      for (let i = 0; i < count; i++) {
        const a = Math.acos(1 - (2 * (i + 0.5)) / count);
        const b = i * 2.399963 + time;
        const X = Math.sin(a) * Math.cos(b);
        const Y = Math.cos(a);
        const Z = Math.sin(a) * Math.sin(b);
        const yy = Y * 0.86 - Z * 0.51;
        const zz = Y * 0.51 + Z * 0.86;
        const factor = 1 + zz * 0.22;
        points.push({
          x: cx + X * radius * factor + px,
          y: cy + yy * radius * factor + py,
          z: zz,
          X,
          Y,
          Z,
        });
      }

      ctx.lineWidth = 0.65;
      for (let i = 0; i < points.length; i++) {
        for (let j = i + 1; j < points.length; j++) {
          const a = points[i];
          const b = points[j];
          const d = Math.hypot(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
          if (d < 0.49) {
            const alpha = (isLight ? 0.1 : 0.065) + (a.z + b.z + 2) * (isLight ? 0.09 : 0.075);
            ctx.strokeStyle = `rgba(${edgeRgb}, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      for (const pt of points) {
        const alpha = (isLight ? 0.32 : 0.25) + (pt.z + 1) * 0.32;
        ctx.fillStyle = `rgba(${nodeRgb}, ${alpha})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.15 + (pt.z + 1) * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle tilted orbital ring
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.28);
      ctx.strokeStyle = ringColor;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.32, radius * 0.67, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    if (reducedMotion) {
      drawFrame(0);
    } else {
      rafId = window.requestAnimationFrame(drawFrame);
    }

    return () => {
      ro?.disconnect();
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block h-full w-full"
    />
  );
}
