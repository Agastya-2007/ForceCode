import { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: ReactNode;
}

export function EmptyState({ title, description, action, icon }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div
        className="mb-3 flex h-10 w-10 items-center justify-center rounded-full border"
        style={{
          backgroundColor: 'var(--fc-accent-soft)',
          borderColor: 'var(--fc-accent-border)',
          color: 'var(--fc-accent)',
        }}
      >
        {icon ?? <Sparkles size={16} aria-hidden="true" />}
      </div>
      <p className="font-display text-[14px] font-semibold">{title}</p>
      <p className="mt-1 max-w-sm text-[12px]" style={{ color: 'var(--fc-text-secondary)' }}>
        {description}
      </p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-4" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }, (_, idx) => (
        <div
          key={idx}
          className="h-9 w-full animate-pulse rounded-[7px]"
          style={{ backgroundColor: 'rgba(255, 255, 255, 0.04)' }}
        />
      ))}
    </div>
  );
}
