interface TopicPillProps {
  label: string;
  active?: boolean;
  onClick?: () => void;
}

export function TopicPill({ label, active = false, onClick }: TopicPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="fc-focus cursor-pointer rounded-[6px] border px-3 py-1.5 text-[11px] font-medium capitalize transition-all duration-150 hover:border-[var(--fc-border-amber)] hover:text-[var(--fc-text-primary)]"
      style={{
        backgroundColor: active ? 'var(--fc-accent-soft)' : 'rgba(255, 255, 255, 0.02)',
        borderColor: active ? 'var(--fc-accent-border)' : 'var(--fc-border)',
        color: active ? 'var(--fc-accent-light)' : 'var(--fc-text-secondary)',
      }}
    >
      {label}
    </button>
  );
}
