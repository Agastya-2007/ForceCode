import { ProblemStatus } from '../types';

export function StatusBadge({ status }: { status: ProblemStatus }) {
  if (status === 'solved') {
    return (
      <span
        className="inline-flex items-center text-[15px] leading-none font-medium"
        style={{ color: 'var(--fc-success)' }}
        title="Solved (Sample)"
      >
        <span aria-hidden="true">✓</span>
        <span className="sr-only">Solved</span>
      </span>
    );
  }
  if (status === 'attempted') {
    return (
      <span
        className="inline-flex items-center text-[15px] leading-none font-medium"
        style={{ color: 'var(--fc-warning)' }}
        title="Attempted (Sample)"
      >
        <span aria-hidden="true">◷</span>
        <span className="sr-only">Attempted</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center text-[15px] leading-none"
      style={{ color: 'var(--fc-text-muted)' }}
      title="Unsolved"
    >
      <span aria-hidden="true">○</span>
      <span className="sr-only">Unsolved</span>
    </span>
  );
}
