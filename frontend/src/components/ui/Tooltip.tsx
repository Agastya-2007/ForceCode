import { ReactNode } from 'react';

interface TooltipProps {
  content: string;
  children: ReactNode;
}

export function Tooltip({ content, children }: TooltipProps) {
  return (
    <span className="group relative inline-flex items-center">
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-[6px] border px-2 py-1 text-[11px] opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100"
        style={{
          backgroundColor: 'var(--fc-bg-surface-solid)',
          borderColor: 'var(--fc-border-strong)',
          color: 'var(--fc-text-primary)',
        }}
      >
        {content}
      </span>
    </span>
  );
}
