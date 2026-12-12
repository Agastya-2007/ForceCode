import { ApiSubmissionItem, LanguageId } from '../types';

const SNAPSHOT_STORAGE_KEY = 'forcecode_submission_snapshots_v1';

export interface CreateSnapshotInput {
  id: number;
  contestId: number | null;
  problemId: string;
  problemIndex: string;
  problemName: string;
  problemRating?: number | null;
  language: string;
  languageId: LanguageId;
  verdict: string;
  timeMs: number;
  memoryBytes: number;
  passedTestCount?: number;
  sourceCode: string;
  creationTimeSeconds?: number;
}

function freezeSubmission(record: ApiSubmissionItem): Readonly<ApiSubmissionItem> {
  return Object.freeze({ ...record });
}

function readStoredSnapshots(): ApiSubmissionItem[] {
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
): Readonly<ApiSubmissionItem> {
  const existing = readStoredSnapshots();
  const duplicate = existing.find((s) => s.submission_id === input.id);
  if (duplicate) {
    return freezeSubmission(duplicate);
  }

  const immutableSource = String(input.sourceCode);
  const record: ApiSubmissionItem = {
    submission_id: input.id,
    problem_id: input.problemId,
    contest_id: input.contestId,
    problem_index: input.problemIndex,
    problem_name: input.problemName,
    problem_rating: input.problemRating ?? null,
    tags: [],
    programming_language: input.language,
    language_id: input.languageId,
    verdict: input.verdict,
    testset: 'TESTS',
    passed_test_count: input.passedTestCount ?? null,
    time_consumed_millis: input.timeMs,
    memory_consumed_bytes: input.memoryBytes,
    creation_time_seconds: input.creationTimeSeconds ?? Math.floor(Date.now() / 1000),
    source_origin: 'forcecode_snapshot',
    source_code: immutableSource,
  };

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(
      SNAPSHOT_STORAGE_KEY,
      JSON.stringify([record, ...existing]),
    );
  }

  return freezeSubmission(record);
}

export function getLocalSnapshotsForProblem(
  problemId?: string,
): Readonly<ApiSubmissionItem>[] {
  const stored = readStoredSnapshots();
  const filtered = problemId
    ? stored.filter((s) => s.problem_id.toLowerCase() === problemId.toLowerCase())
    : stored;
  return filtered.map(freezeSubmission);
}

export function getSubmissionSnapshotById(
  submissionId: number,
): Readonly<ApiSubmissionItem> | null {
  const found = readStoredSnapshots().find((s) => s.submission_id === submissionId);
  return found ? freezeSubmission(found) : null;
}

export function getCodeforcesSubmissionUrl(
  contestId: number | null,
  submissionId: number,
): string {
  if (contestId !== null) {
    if (contestId >= 100000) {
      return `https://codeforces.com/gym/${contestId}/submission/${submissionId}`;
    }
    return `https://codeforces.com/contest/${contestId}/submission/${submissionId}`;
  }
  return 'https://codeforces.com/problemset/status';
}

export function inferLanguageId(programmingLanguage: string): LanguageId {
  const lower = programmingLanguage.toLowerCase();
  if (lower.includes('pypy')) return 'pypy3';
  if (lower.includes('python')) return 'python3';
  if (lower.includes('java')) return 'java21';
  if (lower.includes('17')) return 'cpp17';
  return 'cpp20';
}
