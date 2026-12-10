export type ThemeMode = 'dark' | 'light';

export type LanguageId = 'cpp20' | 'python3' | 'java21';

export type ProblemStatus = 'solved' | 'attempted' | 'unsolved';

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
  user_status: ProblemStatus | null;
  user_attempts: number | null;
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

export interface SampleTestCase {
  input: string;
  output: string;
}

export type StatementImportSource = 'extension' | 'manual' | 'companion';

export interface ApiProblemStatement {
  problem_id: string;
  title: string;
  time_limit: string | null;
  memory_limit: string | null;
  input_format_label: string | null;
  output_format_label: string | null;
  statement_html: string;
  input_spec_html: string | null;
  output_spec_html: string | null;
  notes_html: string | null;
  samples: SampleTestCase[];
  source_url: string;
  import_source: StatementImportSource;
  size_bytes: number;
  imported_at: string;
}

export interface ApiStatementCacheStats {
  cached_count: number;
  total_bytes: number;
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

export type UserAuthMode = 'public_lookup' | 'oidc_authenticated';

export interface ApiUserProfile {
  handle: string;
  rating: number | null;
  max_rating: number | null;
  rank: string | null;
  max_rank: string | null;
  avatar: string | null;
  title_photo: string | null;
  country: string | null;
  organization: string | null;
  contribution: number | null;
  registration_time_seconds: number | null;
  is_verified: boolean;
  auth_mode: UserAuthMode;
  last_synced_at: string | null;
  sync_status: string;
  sync_error: string | null;
}

export interface ApiUserSummary {
  total_solved: number;
  total_attempted: number;
  total_submissions: number;
  accepted_submissions: number;
  acceptance_rate: number;
  current_streak_days: number;
  longest_streak_days: number;
  contests_count: number;
}

export interface ApiRatingChange {
  contest_id: number;
  contest_name: string;
  rank: number | null;
  old_rating: number;
  new_rating: number;
  rating_update_time_seconds: number;
}

export interface ApiHeatmapDay {
  date: string;
  submissions: number;
  accepted: number;
}

export interface ApiTopicStat {
  tag: string;
  solved: number;
  attempted: number;
  total_attempts: number;
}

export interface ApiDifficultyStat {
  label: string;
  solved: number;
  attempted: number;
}

export interface ApiRatingDistributionItem {
  rating: number;
  solved: number;
}

export type SubmissionSourceOrigin = 'forcecode_snapshot' | 'codeforces_historical';

export interface ApiSubmissionItem {
  submission_id: number;
  problem_id: string;
  contest_id: number | null;
  problem_index: string;
  problem_name: string;
  problem_rating: number | null;
  tags: string[];
  programming_language: string;
  verdict: string | null;
  testset: string | null;
  passed_test_count: number | null;
  time_consumed_millis: number | null;
  memory_consumed_bytes: number | null;
  creation_time_seconds: number;
  source_origin: SubmissionSourceOrigin;
  source_code: string | null;
  language_id?: LanguageId;
}

export interface ApiUserDashboard {
  profile: ApiUserProfile;
  summary: ApiUserSummary;
  rating_history: ApiRatingChange[];
  heatmap: ApiHeatmapDay[];
  topic_stats: ApiTopicStat[];
  difficulty_stats: ApiDifficultyStat[];
  rating_distribution: ApiRatingDistributionItem[];
  recent_submissions: ApiSubmissionItem[];
}

export interface ApiUserSyncResponse {
  sync: {
    status: string;
    handle: string;
    sync_mode: 'full' | 'incremental';
    rating_changes_synced: number;
    submissions_fetched: number;
    total_submissions_cached: number;
    synced_at: string;
  };
  dashboard: ApiUserDashboard;
}

export interface ApiUserSubmissionsResponse {
  handle: string;
  is_verified: boolean;
  auth_mode: UserAuthMode;
  items: ApiSubmissionItem[];
  total: number;
  limit: number;
  offset: number;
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
