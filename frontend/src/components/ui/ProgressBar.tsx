interface ProgressBarProps {
  value: number; // 0 - 100
  className?: string;
  label?: string;
}

export function ProgressBar({ value, className = '', label }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-1.5 w-full overflow-hidden rounded-full ${className}`}
      style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)' }}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{
          width: `${clamped}%`,
          background: 'linear-gradient(90deg, #d96b16, #ffc477)',
          boxShadow: '0 0 8px rgba(255, 138, 0, 0.55)',
        }}
      />
    </div>
  );
}
