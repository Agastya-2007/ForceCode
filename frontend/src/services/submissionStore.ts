import { SAMPLE_SUBMISSIONS } from '../data/mockData';
import { LanguageId, SubmissionPreview, SubmissionVerdict } from '../types';

const SNAPSHOT_STORAGE_KEY = 'forcecode_submission_snapshots_v1';

export interface CreateSnapshotInput {
  id: number;
  contestId: number;
  problemId: string;
  problemName: string;
  language: string;
  languageId: LanguageId;
  verdict: SubmissionVerdict;
  timeMs: number;
  memoryKb: number;
  passedTestCount?: number;
  totalTestCount?: number;
  sourceCode: string;
  submittedAt?: string;
  isDemoData?: boolean;
}

function freezeSubmission(record: SubmissionPreview): Readonly<SubmissionPreview> {
  return Object.freeze({ ...record });
}

function readStoredSnapshots(): SubmissionPreview[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Persists an immutable source-code snapshot for submissions initiated via ForceCode.
 * Snapshots are stored separately from active editor drafts (`fc_draft_*`) and cannot
 * be overwritten once recorded for a submission ID.
 */
export function createSubmissionSnapshot(
  input: CreateSnapshotInput,
): Readonly<SubmissionPreview> {
  const existing = readStoredSnapshots();
  const duplicate = existing.find((s) => s.id === input.id);
  if (duplicate) {
    return freezeSubmission(duplicate);
  }

  // Copy primitive string by value so external buffer mutations cannot affect it
  const immutableSource = String(input.sourceCode);
  const record: SubmissionPreview = {
    id: input.id,
    contestId: input.contestId,
    problemId: input.problemId,
    problemName: input.problemName,
    language: input.language,
    languageId: input.languageId,
    verdict: input.verdict,
    timeMs: input.timeMs,
    memoryKb: input.memoryKb,
    passedTestCount: input.passedTestCount,
    totalTestCount: input.totalTestCount,
    submittedAt: input.submittedAt ?? new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    timestamp: 'Just now',
    sourceOrigin: 'forcecode_snapshot',
    sourceCode: immutableSource,
    isDemoData: input.isDemoData ?? false,
  };

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      SNAPSHOT_STORAGE_KEY,
      JSON.stringify([record, ...existing]),
    );
  }

  return freezeSubmission(record);
}

/**
 * Returns immutable submission records combining locally captured ForceCode snapshots
 * and sample/synced Codeforces records.
 */
export function getSubmissionsForProblem(problemId?: string): Readonly<SubmissionPreview>[] {
  const stored = readStoredSnapshots();
  const seenIds = new Set(stored.map((s) => s.id));
  const combined = [
    ...stored,
    ...SAMPLE_SUBMISSIONS.filter((s) => !seenIds.has(s.id)),
  ];

  const sorted = problemId
    ? [
        ...combined.filter((s) => s.problemId.toLowerCase() === problemId.toLowerCase()),
        ...combined.filter((s) => s.problemId.toLowerCase() !== problemId.toLowerCase()),
      ]
    : combined;

  return sorted.map(freezeSubmission);
}

export function getSubmissionSnapshotById(
  submissionId: number,
): Readonly<SubmissionPreview> | null {
  const all = getSubmissionsForProblem();
  return all.find((s) => s.id === submissionId) ?? null;
}

export function getCodeforcesSubmissionUrl(contestId: number, submissionId: number): string {
  return `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;
}
