import { Info } from 'lucide-react';

interface SampleDataBannerProps {
  context: string;
}

export function SampleDataBanner({ context }: SampleDataBannerProps) {
  return (
    <div
      role="note"
      className="flex items-center justify-between gap-3 rounded-md border px-3 py-1.5 text-[12px]"
      style={{
        backgroundColor: 'var(--fc-bg-surface)',
        borderColor: 'var(--fc-border)',
        color: 'var(--fc-text-secondary)',
      }}
    >
      <div className="flex items-center gap-2">
        <Info size={14} style={{ color: 'var(--fc-accent)' }} className="shrink-0" />
        <span>
          <strong style={{ color: 'var(--fc-text-primary)' }}>Sample Data Preview:</strong>{' '}
          {context}
        </span>
      </div>
      <span
        className="hidden shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wide sm:inline-block"
        style={{
          backgroundColor: 'var(--fc-accent-soft)',
          color: 'var(--fc-accent)',
        }}
      >
        Mock · Phase 1
      </span>
    </div>
  );
}
