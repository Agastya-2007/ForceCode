import { CheckCircle2, Circle, Clock } from 'lucide-react';
import { ProblemStatus } from '../types';

export function StatusBadge({ status }: { status: ProblemStatus }) {
  if (status === 'solved') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[12px] font-medium"
        style={{ color: 'var(--fc-success)' }}
        title="Solved (Sample)"
      >
        <CheckCircle2 size={14} aria-hidden="true" />
        <span className="sr-only">Solved</span>
      </span>
    );
  }
  if (status === 'attempted') {
    return (
      <span
        className="inline-flex items-center gap-1 text-[12px] font-medium"
        style={{ color: 'var(--fc-accent)' }}
        title="Attempted (Sample)"
      >
        <Clock size={14} aria-hidden="true" />
        <span className="sr-only">Attempted</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 text-[12px]"
      style={{ color: 'var(--fc-text-muted)' }}
      title="Unsolved"
    >
      <Circle size={13} aria-hidden="true" />
      <span className="sr-only">Unsolved</span>
    </span>
  );
}
