import { useId } from 'react';

interface ForceCodeLogoProps {
  size?: number;
  showWordmark?: boolean;
}

export function ForceCodeLogo({ size = 34, showWordmark = true }: ForceCodeLogoProps) {
  const gradId = useId();

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        aria-label="ForceCode lightning logo"
        className="shrink-0"
        style={{ filter: 'drop-shadow(0 0 12px rgba(255, 133, 0, 0.3))' }}
      >
        <defs>
          <linearGradient id={gradId} x2="1" y2="1">
            <stop stopColor="#ffdb9f" />
            <stop offset="1" stopColor="#f47919" />
          </linearGradient>
        </defs>
        <path d="M24 3 5 28h16l-5 17 27-29H26l7-13z" fill={`url(#${gradId})`} />
      </svg>

      {showWordmark && (
        <span
          className="font-display text-[23px] leading-none font-bold tracking-[-0.06em] whitespace-nowrap"
          style={{ color: 'var(--fc-text-primary)' }}
        >
          Force<em className="not-italic" style={{ color: 'var(--fc-accent)' }}>Code</em>
        </span>
      )}
    </span>
  );
}
