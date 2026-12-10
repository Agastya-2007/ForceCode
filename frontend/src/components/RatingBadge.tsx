interface RatingBadgeProps {
  rating: number | null;
}

export function getRatingColor(rating: number): string {
  if (rating < 1200) return '#a6abb5'; // Newbie
  if (rating < 1400) return '#59bd8c'; // Pupil
  if (rating < 1600) return '#61b9d1'; // Specialist
  if (rating < 1900) return '#85a9ed'; // Expert
  if (rating < 2100) return '#c084fc'; // Candidate Master
  return '#ff9a36'; // Master+
}

export function RatingBadge({ rating }: RatingBadgeProps) {
  if (rating === null) {
    return (
      <span
        className="inline-flex items-center rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium"
        style={{
          color: 'var(--fc-text-muted)',
          borderColor: 'var(--fc-border)',
          backgroundColor: 'rgba(255, 255, 255, 0.02)',
        }}
      >
        Unrated
      </span>
    );
  }

  const color = getRatingColor(rating);
  return (
    <span
      className="inline-flex items-center rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium"
      style={{
        color,
        borderColor: `color-mix(in srgb, ${color} 55%, transparent)`,
        backgroundColor: `color-mix(in srgb, ${color} 7%, transparent)`,
      }}
    >
      {rating}
    </span>
  );
}
