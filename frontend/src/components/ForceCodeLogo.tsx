export function ForceCodeLogo({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x="1"
        y="1"
        width="26"
        height="26"
        rx="6"
        fill="var(--fc-bg-elevated)"
        stroke="var(--fc-border-strong)"
        strokeWidth="1.2"
      />
      {/* Left bracket */}
      <path
        d="M11 9L6.5 14L11 19"
        stroke="var(--fc-text-primary)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Right orange chevron/bolt */}
      <path
        d="M15.5 8.5L21 14L15.5 19.5"
        stroke="var(--fc-accent)"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Subtle accent bar */}
      <circle cx="14" cy="14" r="1.4" fill="var(--fc-accent)" />
    </svg>
  );
}
