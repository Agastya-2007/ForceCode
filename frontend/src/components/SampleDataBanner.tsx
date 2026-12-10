import { Info } from 'lucide-react';

interface SampleDataBannerProps {
  context: string;
}

export function SampleDataBanner({ context }: SampleDataBannerProps) {
  return (
    <div
      role="note"
      className="flex items-center justify-between gap-3 rounded-[10px] border px-3.5 py-2 text-[12px] backdrop-blur-md"
      style={{
        background: 'linear-gradient(120deg, rgba(255, 154, 54, 0.06), rgba(255, 255, 255, 0.015))',
        borderColor: 'var(--fc-accent-border)',
        color: 'var(--fc-text-secondary)',
      }}
    >
      <div className="flex items-center gap-2">
        <Info size={14} style={{ color: 'var(--fc-accent)' }} className="shrink-0" aria-hidden="true" />
        <span>
          <strong style={{ color: 'var(--fc-text-primary)' }}>Sample Data Preview:</strong>{' '}
          {context}
        </span>
      </div>
      <span
        className="hidden shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider sm:inline-block"
        style={{
          backgroundColor: 'var(--fc-accent-soft)',
          borderColor: 'var(--fc-accent-border)',
          color: 'var(--fc-accent)',
        }}
      >
        Mock · Phase 1.5
      </span>
    </div>
  );
}
