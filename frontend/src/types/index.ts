export type ThemeMode = 'dark' | 'light';

export type LanguageId = 'cpp20' | 'python3' | 'java21';

export type ProblemStatus = 'solved' | 'attempted' | 'unsolved';

export type DifficultyTier = 'Newbie' | 'Pupil' | 'Specialist' | 'Expert' | 'Master';

export interface SampleTestCase {
  input: string;
  output: string;
}

export interface ProblemPreview {
  id: string;
  contestId: number;
  index: string;
  name: string;
  rating: number;
  difficulty: DifficultyTier;
  tags: string[];
  solvedCount: number;
  userAttempts: number;
  status: ProblemStatus;
  bookmarked: boolean;
  timeLimit: string;
  memoryLimit: string;
  statementPreview: string;
  inputSpec: string;
  outputSpec: string;
  samples: SampleTestCase[];
}

export type ProblemSortOption =
  | 'solved_desc'
  | 'solved_asc'
  | 'rating_asc'
  | 'rating_desc'
  | 'name_asc'
  | 'newest'
  | 'oldest';

export interface ApiProblem {
  problem_id: string;
  contest_id: number | null;
  problem_index: string;
  name: string;
  problem_type: string | null;
  points: number | null;
  rating: number | null;
  solved_count: number;
  tags: string[];
  contest_name: string | null;
  contest_start_time: number | null;
  updated_at: string;
}

export interface ApiContest {
  id: number;
  name: string;
  type: string | null;
  phase: string | null;
  frozen?: number;
  duration_seconds?: number | null;
  start_time_seconds: number | null;
  updated_at?: string;
}

export interface ApiProblemDetail extends ApiProblem {
  contest: {
    id: number;
    name: string | null;
    type: string | null;
    phase: string | null;
    start_time_seconds: number | null;
  } | null;
}

export interface ApiProblemsResponse {
  items: ApiProblem[];
  total: number;
  limit: number;
  offset: number;
  synced_at: string | null;
  sync_status: string;
}

export interface ApiContestsResponse {
  items: ApiContest[];
  total: number;
  limit: number;
  offset: number;
}

export interface ApiTagItem {
  tag: string;
  count: number;
}

export interface ApiHealthResponse {
  status: string;
  database: string;
  problems_count: number;
  contests_count: number;
  last_synced_at: string | null;
  sync_status: string;
  sync_in_progress: boolean;
  last_sync_error: string | null;
}

export interface ApiSyncResponse {
  status: string;
  contests_synced: number;
  problems_imported: number;
  duplicates_skipped: number;
  malformed_skipped: number;
  unrated_count: number;
  synced_at: string;
}

export interface RatingPoint {
  contestName: string;
  date: string;
  rating: number;
}

export interface TopicStat {
  topic: string;
  solved: number;
  total: number;
}

export type SubmissionVerdict =
  | 'OK'
  | 'WRONG_ANSWER'
  | 'TIME_LIMIT_EXCEEDED'
  | 'COMPILATION_ERROR';

export type SubmissionSourceOrigin = 'forcecode_snapshot' | 'codeforces_historical';

export interface SubmissionPreview {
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
  submittedAt: string;
  timestamp: string;
  sourceOrigin: SubmissionSourceOrigin;
  sourceCode: string | null;
  isDemoData: boolean;
}

export interface StudyPlanPreview {
  id: string;
  title: string;
  subtitle: string;
  level: string;
  problemCount: number;
  solvedCount: number;
  estimatedHours: number;
  topics: string[];
  problemIds: string[];
}

export interface UserProfilePreview {
  handle: string;
  rank: string;
  rating: number;
  maxRating: number;
  maxRank: string;
  totalSolved: number;
  totalSubmissions: number;
  acceptanceRate: number;
  currentStreakDays: number;
}
