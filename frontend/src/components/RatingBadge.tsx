interface RatingBadgeProps {
  rating: number;
}

export function getRatingColor(rating: number): string {
  if (rating < 1200) return '#9ca3af'; // Newbie - neutral gray
  if (rating < 1400) return '#22c55e'; // Pupil - green
  if (rating < 1600) return '#06b6d4'; // Specialist - cyan
  if (rating < 1900) return '#60a5fa'; // Expert - blue
  if (rating < 2100) return '#c084fc'; // CM - purple
  return '#ffa116'; // Master+ - warm orange
}

export function RatingBadge({ rating }: RatingBadgeProps) {
  const color = getRatingColor(rating);
  return (
    <span
      className="inline-flex items-center rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold"
      style={{
        color,
        backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)`,
        border: `1px solid color-mix(in srgb, ${color} 30%, transparent)`,
      }}
    >
      {rating}
    </span>
  );
}
