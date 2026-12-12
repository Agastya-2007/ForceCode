export type ThemeMode = 'dark' | 'light';

export type LanguageId = 'cpp17' | 'cpp20' | 'python3' | 'pypy3' | 'java21';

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

export type SubmissionSourceOrigin =
  | 'forcecode_snapshot'
  | 'codeforces_imported'
  | 'codeforces_historical';

export type SubmissionLinkageMode = 'unlinked' | 'browser_exact' | 'user_confirmed';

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
  linkage_mode?: SubmissionLinkageMode | null;
  handoff_snapshot_code?: string | null;
  imported_at?: string | null;
  intent_id?: string | null;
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

export interface ApiProblemNote {
  exists: boolean;
  owner_scope: 'local_private';
  problem_id: string;
  content_markdown: string;
  approach: string;
  mistakes: string;
  time_complexity: string;
  space_complexity: string;
  code_snippet: string;
  created_at: string | null;
  updated_at: string | null;
}

export interface ApiNoteSummary {
  problem_id: string;
  updated_at: string;
  time_complexity: string;
  space_complexity: string;
}

export interface ApiBookmarkItem {
  problem_id: string;
  category: string;
  labels: string[];
  created_at: string;
  updated_at: string;
  name: string;
  contest_id: number | null;
  problem_index: string | null;
  rating: number | null;
  solved_count: number;
  tags: string[];
  contest_name: string | null;
  user_status: ProblemStatus | null;
  user_attempts: number | null;
}

export interface ApiBookmarksResponse {
  owner_scope: 'local_private';
  items: ApiBookmarkItem[];
  total: number;
  all_count: number;
  categories: string[];
  labels: string[];
}

export interface ApiStudyListItem {
  problem_id: string;
  position: number;
  note: string;
  added_at: string;
  name: string;
  contest_id: number | null;
  problem_index: string | null;
  rating: number | null;
  tags: string[];
  user_status: ProblemStatus | null;
  user_attempts: number | null;
}

export interface ApiStudyList {
  id: string;
  owner_scope: 'local_private';
  title: string;
  description: string;
  category: string;
  item_count: number;
  solved_count: number;
  attempted_count: number;
  completion_pct: number;
  continue_problem_id: string | null;
  problem_ids: string[];
  items?: ApiStudyListItem[];
  created_at: string;
  updated_at: string;
}

export interface ApiStudyListsResponse {
  owner_scope: 'local_private';
  items: ApiStudyList[];
}

export interface ApiCuratedPlanProblem {
  order: number;
  problem_id: string;
  name: string;
  rating: number | null;
  tags: string[];
  solved_count: number;
  contest_name: string | null;
  stage: string;
  rationale: string;
  user_status: ProblemStatus | null;
  user_attempts: number | null;
}

export interface ApiCuratedPlan {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  level: string;
  estimated_hours: number;
  topics: string[];
  disclaimer: string;
  problem_count: number;
  solved_count: number;
  attempted_count: number;
  completion_pct: number;
  continue_problem_id: string | null;
  items: ApiCuratedPlanProblem[];
}

export interface ApiCuratedPlansResponse {
  items: ApiCuratedPlan[];
  total: number;
  handle: string | null;
}

export type RevisionReason =
  | 'solved_with_hints'
  | 'solved_independently'
  | 'important'
  | 'difficult'
  | 'retry_needed';

export interface ApiRevisionItem {
  problem_id: string;
  name: string;
  contest_id: number | null;
  problem_index: string | null;
  rating: number | null;
  tags: string[];
  reason: RevisionReason;
  next_revision_date: string | null;
  last_revised_at: string | null;
  revision_count: number;
  completed: boolean;
  is_overdue: boolean;
  is_due_today: boolean;
  notes: string;
  created_at: string;
  updated_at: string;
  user_status: ProblemStatus | null;
  user_attempts: number | null;
}

export interface ApiRevisionsResponse {
  owner_scope: 'local_private';
  items: ApiRevisionItem[];
  summary: {
    total: number;
    pending: number;
    completed: number;
    due_today_or_overdue: number;
  };
  calendar_counts: Record<string, number>;
}

export type RecommendationCategory =
  | 'revision_due'
  | 'unfinished_attempt'
  | 'topic_gap'
  | 'rating_step';

export interface ApiRecommendationItem {
  problem_id: string;
  name: string;
  contest_id: number | null;
  problem_index: string | null;
  rating: number | null;
  solved_count: number;
  tags: string[];
  user_status: ProblemStatus;
  user_attempts: number;
  category: RecommendationCategory;
  score: number;
  reason: string;
}

export interface ApiRecommendationsResponse {
  handle: string | null;
  handle_required: boolean;
  owner_scope: 'local_private';
  profile_summary: {
    current_rating: number | null;
    effective_target_rating: number;
    recommended_band: [number, number];
    solved_count: number;
    unfinished_count: number;
    weak_topics: { tag: string; solved: number; attempted: number }[];
    strong_topics: { tag: string; solved: number }[];
    recent_focus_tags: string[];
    recent_avg_rating: number | null;
  } | null;
  items: ApiRecommendationItem[];
}

export type ComparisonMode = 'normalized' | 'exact';

export type ExecutionCaseStatus =
  | 'passed'
  | 'wrong_output'
  | 'completed'
  | 'compile_error'
  | 'runtime_error'
  | 'time_limit'
  | 'memory_limit';

export interface ExecutionCaseInput {
  label: string;
  input: string;
  expected_output: string | null;
  is_custom: boolean;
}

export interface ExecutionCaseResult {
  index: number;
  label: string;
  is_custom: boolean;
  status: ExecutionCaseStatus;
  stdin: string;
  expected_output: string | null;
  actual_output: string;
  stderr: string;
  compile_output: string;
  time_ms: number | null;
  memory_kb: number | null;
  whitespace_only_diff: boolean;
  provider_status: string;
}

export interface ApiExecutionRun {
  run_id: string;
  owner_scope: 'local_private';
  problem_id: string;
  language: string;
  language_version: string;
  provider: string;
  fallback_used: boolean;
  comparison_mode: ComparisonMode;
  overall_status: ExecutionCaseStatus | 'provider_error';
  passed_count: number;
  verifiable_count: number;
  total_count: number;
  is_official_judge: false;
  source_code: string;
  cases: ExecutionCaseResult[];
  created_at: string;
}

export interface ApiRunHistoryResponse {
  owner_scope: 'local_private';
  problem_id: string;
  items: ApiExecutionRun[];
}

export interface ApiRuntimeLanguage {
  key: string;
  version_label: string;
  primary_provider: string | null;
}

export interface ApiRuntimesResponse {
  languages: ApiRuntimeLanguage[];
  providers: {
    name: string;
    enabled: boolean;
    languages: { key: string; version_label: string; available: boolean }[];
  }[];
  limits: {
    max_source_bytes: number;
    max_io_bytes: number;
    max_cases_per_run: number;
    cpu_time_limit_seconds: number;
    memory_limit_kb: number;
  };
  privacy_notice: string;
  judge_disclaimer: string;
}

// ==============================================================================
// Phase 8: Official Codeforces OIDC Authentication & Local Sessions
// ==============================================================================

export interface ApiAuthAccount {
  owner_id: string;
  cf_sub: string;
  handle: string;
  avatar: string | null;
  rating: number | null;
  rank: string | null;
  last_login_at: string | null;
}

export interface ApiLocalMigrationSummary {
  notes_count: number;
  bookmarks_count: number;
  lists_count: number;
  revisions_count: number;
  run_history_count: number;
  total_items: number;
}

export interface ApiAuthSession {
  authenticated: boolean;
  auth_mode: 'oidc_verified' | 'anonymous_local';
  oidc_configured: boolean;
  account: ApiAuthAccount | null;
  csrf_token: string | null;
  local_migration_summary: ApiLocalMigrationSummary | null;
  permissions: {
    can_read_public_stats: boolean;
    identity_verified: boolean;
    allow_anonymous_private_storage?: boolean;
    exec_requires_auth?: boolean;
    submissions_enabled?: boolean;
    can_submit_official: boolean;
    submission_note: string;
  };
}

export interface ApiMigrationResult {
  action: 'migrate' | 'dismiss';
  migrated: boolean;
  notes_migrated?: number;
  bookmarks_migrated?: number;
  lists_migrated?: number;
  revisions_migrated?: number;
  runs_migrated?: number;
  conflicts_preserved?: number;
  remaining_local?: ApiLocalMigrationSummary;
}

// ==============================================================================
// Phase 9: Official Codeforces Submission Intents & Private Source Imports
// ==============================================================================

export type SubmissionIntentStatus =
  | 'awaiting_submission'
  | 'needs_confirmation'
  | 'in_queue'
  | 'testing'
  | 'terminal'
  | 'cancelled'
  | 'error';

export interface ApiSubmissionCandidate {
  submission_id: number;
  problem_id: string;
  contest_id: number | null;
  verdict: string | null;
  programming_language: string;
  passed_test_count: number | null;
  time_consumed_millis: number | null;
  memory_consumed_bytes: number | null;
  creation_time_seconds: number;
}

export interface ApiSubmissionIntent {
  id: string;
  owner_id: string;
  cf_handle: string;
  problem_id: string;
  contest_id: number | null;
  problem_index: string;
  language_id: LanguageId;
  language_label: string;
  handoff_source_code: string;
  source_sha256: string;
  submit_url: string;
  target_mode: 'problemset' | 'contest' | 'gym';
  contest_phase: string | null;
  baseline_submission_id: number | null;
  official_submission_id: number | null;
  linkage_mode: SubmissionLinkageMode;
  status: SubmissionIntentStatus;
  verdict: string | null;
  programming_language: string | null;
  passed_test_count: number | null;
  time_consumed_millis: number | null;
  memory_consumed_bytes: number | null;
  submission_time_seconds: number | null;
  candidates: ApiSubmissionCandidate[];
  status_note: string;
  created_at: string;
  updated_at: string;
  profile_synced?: boolean;
}

export interface ApiImportedSubmissionSource {
  owner_id: string;
  submission_id: number;
  problem_id: string;
  contest_id: number | null;
  author_handle: string;
  programming_language: string;
  source_code: string;
  source_url: string;
  imported_at: string;
}

// ==============================================================================
// Phase 10A: Gamification, Practice Goals & Interactive DSA Skill Tree
// ==============================================================================

export interface ApiAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
  progress: number;
  target: number;
}

export interface ApiXpEvent {
  event_key: string;
  category: string;
  title: string;
  xp_amount: number;
  created_at: string;
}

export interface ApiGamificationSummary {
  is_verified_account: boolean;
  disclaimer: string;
  xp_total: number;
  level: number;
  current_level_xp: number;
  next_level_xp: number;
  level_progress_pct: number;
  newly_awarded: { event_key: string; title: string; xp: number }[];
  goals: {
    daily_goal: number;
    daily_completed: number;
    weekly_goal: number;
    weekly_completed: number;
  };
  periods: {
    weekly_submissions: number;
    weekly_solved: number;
    monthly_submissions: number;
    monthly_solved: number;
    current_streak_days: number;
    longest_streak_days: number;
  };
  rating_milestone: {
    current_rating: number | null;
    max_rating: number | null;
    target_rating: number;
    target_rank: string;
    progress_pct: number;
  };
  achievements: ApiAchievement[];
  recent_events: ApiXpEvent[];
}

export interface ApiSkillNodeProblem {
  problem_id: string;
  name: string;
  rating: number | null;
  status: 'attempted' | 'unsolved';
}

export interface ApiSkillNode {
  id: string;
  title: string;
  tags: string[];
  prerequisites: string[];
  recommended_ratings: [number, number];
  plan_ids: string[];
  tier: number;
  x: number;
  y: number;
  summary: string;
  solved_count: number;
  attempted_count: number;
  stage_label: 'Not Started' | 'Exploring' | 'Practiced';
  study_plans: { id: string; title: string; level: string }[];
  recommended_problems: ApiSkillNodeProblem[];
}

export interface ApiSkillTreeResponse {
  handle: string | null;
  disclaimer: string;
  nodes: ApiSkillNode[];
}
