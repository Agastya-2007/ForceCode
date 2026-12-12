import {
  ApiAuthSession,
  ApiBookmarkItem,
  ApiBookmarksResponse,
  ApiContestsResponse,
  ApiCuratedPlansResponse,
  ApiExecutionRun,
  ApiGamificationSummary,
  ApiHealthResponse,
  ApiImportedSubmissionSource,
  ApiMigrationResult,
  ApiNoteSummary,
  ApiProblemDetail,
  ApiProblemNote,
  ApiProblemsResponse,
  ApiProblemStatement,
  ApiRecommendationsResponse,
  ApiRevisionItem,
  ApiRevisionsResponse,
  ApiRunHistoryResponse,
  ApiRuntimesResponse,
  ApiSkillTreeResponse,
  ApiStatementCacheStats,
  ApiStudyList,
  ApiStudyListsResponse,
  ApiSubmissionIntent,
  ApiSyncResponse,
  ApiTagItem,
  ApiUserDashboard,
  ApiUserSubmissionsResponse,
  ApiUserSyncResponse,
  ComparisonMode,
  ExecutionCaseInput,
  ProblemSortOption,
  ProblemStatus,
  RevisionReason,
  SampleTestCase,
  StatementImportSource,
} from '../types';

let _authCsrfToken: string | null = null;

export function setAuthCsrfToken(token: string | null): void {
  _authCsrfToken = token;
}

export class ApiError extends Error {
  status: number;
  rateLimited: boolean;

  constructor(message: string, status = 500, rateLimited = false) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.rateLimited = rateLimited;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const method = (init?.method ?? 'GET').toUpperCase();
  const isStateChanging = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);
  const csrfHeaders: Record<string, string> =
    isStateChanging && _authCsrfToken ? { 'X-CSRF-Token': _authCsrfToken } : {};

  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      credentials: init?.credentials ?? 'same-origin',
      headers: {
        Accept: 'application/json',
        ...csrfHeaders,
        ...(init?.headers ?? {}),
      },
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiError(
      'Unable to reach the ForceCode backend API. Confirm FastAPI is running on port 8000.',
      0,
    );
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (!response.ok) {
    let message = `Request failed with HTTP ${response.status}`;
    let rateLimited = response.status === 429;
    if (body && typeof body === 'object' && 'detail' in body) {
      const detail = (body as { detail: unknown }).detail;
      if (typeof detail === 'string') {
        message = detail;
      } else if (detail && typeof detail === 'object') {
        const d = detail as { error?: string; rate_limited?: boolean };
        if (d.error) message = d.error;
        if (typeof d.rate_limited === 'boolean') rateLimited = d.rate_limited;
      }
    }
    throw new ApiError(message, response.status, rateLimited);
  }

  return body as T;
}

export interface ProblemsQueryParams {
  search?: string;
  tags?: string[];
  tagMode?: 'and' | 'or';
  minRating?: number | null;
  maxRating?: number | null;
  includeUnrated?: boolean;
  onlyUnrated?: boolean;
  contestId?: number | null;
  handle?: string | null;
  userStatus?: 'all' | ProblemStatus;
  sort?: ProblemSortOption;
  limit?: number;
  offset?: number;
}

export function getHealth(signal?: AbortSignal): Promise<ApiHealthResponse> {
  return requestJson<ApiHealthResponse>('/api/health', { signal });
}

export function syncProblems(): Promise<ApiSyncResponse> {
  return requestJson<ApiSyncResponse>('/api/sync/problems', { method: 'POST' });
}

export function getProblems(
  query: ProblemsQueryParams,
  signal?: AbortSignal,
): Promise<ApiProblemsResponse> {
  const params = new URLSearchParams();

  if (query.search?.trim()) params.set('search', query.search.trim());
  if (query.tags && query.tags.length > 0) {
    for (const tag of query.tags) {
      params.append('tags', tag);
    }
    params.set('tag_mode', query.tagMode ?? 'or');
  }
  if (query.onlyUnrated) {
    params.set('only_unrated', 'true');
  } else {
    if (query.minRating !== null && query.minRating !== undefined) {
      params.set('min_rating', String(query.minRating));
    }
    if (query.maxRating !== null && query.maxRating !== undefined) {
      params.set('max_rating', String(query.maxRating));
    }
    params.set('include_unrated', String(query.includeUnrated ?? true));
  }
  if (query.contestId !== null && query.contestId !== undefined) {
    params.set('contest_id', String(query.contestId));
  }
  if (query.handle?.trim()) {
    params.set('handle', query.handle.trim());
    if (query.userStatus && query.userStatus !== 'all') {
      params.set('user_status', query.userStatus);
    }
  }
  if (query.sort) params.set('sort', query.sort);
  params.set('limit', String(query.limit ?? 50));
  params.set('offset', String(query.offset ?? 0));

  return requestJson<ApiProblemsResponse>(`/api/problems?${params.toString()}`, {
    signal,
  });
}

export function getProblemById(
  problemId: string,
  signal?: AbortSignal,
  handle?: string | null,
): Promise<ApiProblemDetail> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiProblemDetail>(
    `/api/problems/${encodeURIComponent(problemId)}${qs}`,
    { signal },
  );
}

export async function getTags(signal?: AbortSignal): Promise<ApiTagItem[]> {
  const res = await requestJson<{ items: ApiTagItem[] }>('/api/tags', { signal });
  return res.items;
}

export function getContests(
  params?: { search?: string; limit?: number; offset?: number },
  signal?: AbortSignal,
): Promise<ApiContestsResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  qs.set('limit', String(params?.limit ?? 50));
  qs.set('offset', String(params?.offset ?? 0));
  return requestJson<ApiContestsResponse>(`/api/contests?${qs.toString()}`, {
    signal,
  });
}

export function syncUser(
  handle: string,
  incremental = true,
): Promise<ApiUserSyncResponse> {
  return requestJson<ApiUserSyncResponse>(
    `/api/users/${encodeURIComponent(handle.trim())}/sync?incremental=${String(incremental)}`,
    { method: 'POST' },
  );
}

export function getUserDashboard(
  handle: string,
  signal?: AbortSignal,
): Promise<ApiUserDashboard> {
  return requestJson<ApiUserDashboard>(
    `/api/users/${encodeURIComponent(handle.trim())}/dashboard`,
    { signal },
  );
}

export function getUserSubmissions(
  handle: string,
  params?: { problemId?: string; verdict?: string; limit?: number; offset?: number },
  signal?: AbortSignal,
): Promise<ApiUserSubmissionsResponse> {
  const qs = new URLSearchParams();
  if (params?.problemId?.trim()) qs.set('problem_id', params.problemId.trim());
  if (params?.verdict?.trim()) qs.set('verdict', params.verdict.trim());
  qs.set('limit', String(params?.limit ?? 50));
  qs.set('offset', String(params?.offset ?? 0));
  return requestJson<ApiUserSubmissionsResponse>(
    `/api/users/${encodeURIComponent(handle.trim())}/submissions?${qs.toString()}`,
    { signal },
  );
}

export function getProblemStatement(
  problemId: string,
  signal?: AbortSignal,
): Promise<ApiProblemStatement> {
  return requestJson<ApiProblemStatement>(
    `/api/problems/${encodeURIComponent(problemId)}/statement`,
    { signal },
  );
}

export interface SaveStatementPayload {
  title: string;
  time_limit?: string | null;
  memory_limit?: string | null;
  input_format_label?: string | null;
  output_format_label?: string | null;
  statement_html: string;
  input_spec_html?: string | null;
  output_spec_html?: string | null;
  notes_html?: string | null;
  samples: SampleTestCase[];
  source_url: string;
  import_source: StatementImportSource;
}

export function saveProblemStatement(
  problemId: string,
  payload: SaveStatementPayload,
): Promise<ApiProblemStatement> {
  return requestJson<ApiProblemStatement>(
    `/api/problems/${encodeURIComponent(problemId)}/statement`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
  );
}

export function deleteProblemStatement(problemId: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(
    `/api/problems/${encodeURIComponent(problemId)}/statement`,
    { method: 'DELETE' },
  );
}

export function getStatementCacheStats(
  signal?: AbortSignal,
): Promise<ApiStatementCacheStats> {
  return requestJson<ApiStatementCacheStats>('/api/statements/stats', { signal });
}

export function importCompanionJson(
  payload: unknown,
): Promise<ApiProblemStatement> {
  return requestJson<ApiProblemStatement>('/api/import/companion', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

// ==============================================================================
// Phase 6: Notes, Bookmarks, Custom Lists, Study Plans, Revisions & Recommendations
// ==============================================================================

export function listNoteSummaries(
  signal?: AbortSignal,
): Promise<{ owner_scope: string; items: ApiNoteSummary[] }> {
  return requestJson('/api/notes', { signal });
}

export function getProblemNote(
  problemId: string,
  signal?: AbortSignal,
): Promise<ApiProblemNote> {
  return requestJson<ApiProblemNote>(`/api/notes/${encodeURIComponent(problemId)}`, { signal });
}

export interface SaveNotePayload {
  content_markdown: string;
  approach: string;
  mistakes: string;
  time_complexity: string;
  space_complexity: string;
  code_snippet: string;
}

export function saveProblemNote(
  problemId: string,
  payload: SaveNotePayload,
): Promise<ApiProblemNote> {
  return requestJson<ApiProblemNote>(`/api/notes/${encodeURIComponent(problemId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteProblemNote(problemId: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(`/api/notes/${encodeURIComponent(problemId)}`, {
    method: 'DELETE',
  });
}

export function getBookmarks(
  params?: { search?: string; category?: string; label?: string; handle?: string | null },
  signal?: AbortSignal,
): Promise<ApiBookmarksResponse> {
  const qs = new URLSearchParams();
  if (params?.search?.trim()) qs.set('search', params.search.trim());
  if (params?.category && params.category !== 'all') qs.set('category', params.category);
  if (params?.label && params.label !== 'all') qs.set('label', params.label);
  if (params?.handle?.trim()) qs.set('handle', params.handle.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson<ApiBookmarksResponse>(`/api/bookmarks${suffix}`, { signal });
}

export function upsertBookmark(
  problemId: string,
  payload: { category?: string; labels?: string[] },
): Promise<ApiBookmarkItem> {
  return requestJson<ApiBookmarkItem>(`/api/bookmarks/${encodeURIComponent(problemId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function removeBookmark(problemId: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(`/api/bookmarks/${encodeURIComponent(problemId)}`, {
    method: 'DELETE',
  });
}

export function migrateBookmarks(
  problemIds: string[],
): Promise<{ imported_count: number; bookmarks: ApiBookmarksResponse }> {
  return requestJson('/api/bookmarks/migrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problem_ids: problemIds }),
  });
}

export function getCuratedStudyPlans(
  handle?: string | null,
  signal?: AbortSignal,
): Promise<ApiCuratedPlansResponse> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiCuratedPlansResponse>(`/api/study-plans${qs}`, { signal });
}

export function getCustomLists(
  handle?: string | null,
  signal?: AbortSignal,
): Promise<ApiStudyListsResponse> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiStudyListsResponse>(`/api/lists${qs}`, { signal });
}

export function createCustomList(payload: {
  title: string;
  description?: string;
  category?: string;
}): Promise<ApiStudyList> {
  return requestJson<ApiStudyList>('/api/lists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateCustomList(
  listId: string,
  payload: { title?: string; description?: string; category?: string },
): Promise<ApiStudyList> {
  return requestJson<ApiStudyList>(`/api/lists/${encodeURIComponent(listId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteCustomList(listId: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(`/api/lists/${encodeURIComponent(listId)}`, {
    method: 'DELETE',
  });
}

export function addProblemToCustomList(
  listId: string,
  problemId: string,
  note = '',
  handle?: string | null,
): Promise<ApiStudyList> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiStudyList>(`/api/lists/${encodeURIComponent(listId)}/items${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problem_id: problemId, note }),
  });
}

export function removeProblemFromCustomList(
  listId: string,
  problemId: string,
  handle?: string | null,
): Promise<ApiStudyList> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiStudyList>(
    `/api/lists/${encodeURIComponent(listId)}/items/${encodeURIComponent(problemId)}${qs}`,
    { method: 'DELETE' },
  );
}

export function reorderCustomList(
  listId: string,
  problemIds: string[],
  handle?: string | null,
): Promise<ApiStudyList> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiStudyList>(`/api/lists/${encodeURIComponent(listId)}/reorder${qs}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problem_ids: problemIds }),
  });
}

export function getRevisions(
  params?: {
    reason?: string;
    status?: string;
    due_filter?: string;
    date_filter?: string;
    handle?: string | null;
  },
  signal?: AbortSignal,
): Promise<ApiRevisionsResponse> {
  const qs = new URLSearchParams();
  if (params?.reason && params.reason !== 'all') qs.set('reason', params.reason);
  if (params?.status && params.status !== 'all') qs.set('status', params.status);
  if (params?.due_filter && params.due_filter !== 'all') qs.set('due_filter', params.due_filter);
  if (params?.date_filter) qs.set('date_filter', params.date_filter);
  if (params?.handle?.trim()) qs.set('handle', params.handle.trim());
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson<ApiRevisionsResponse>(`/api/revisions${suffix}`, { signal });
}

export function upsertRevision(
  problemId: string,
  payload: {
    reason: RevisionReason;
    next_revision_date?: string | null;
    completed?: boolean;
    notes?: string;
  },
): Promise<ApiRevisionItem> {
  return requestJson<ApiRevisionItem>(`/api/revisions/${encodeURIComponent(problemId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function completeRevision(
  problemId: string,
  payload?: { next_revision_date?: string | null; mark_completed?: boolean },
): Promise<ApiRevisionItem> {
  return requestJson<ApiRevisionItem>(
    `/api/revisions/${encodeURIComponent(problemId)}/complete`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload ?? { mark_completed: true }),
    },
  );
}

export function deleteRevision(problemId: string): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(`/api/revisions/${encodeURIComponent(problemId)}`, {
    method: 'DELETE',
  });
}

export function getRecommendations(
  params: {
    handle?: string | null;
    target_rating?: number | null;
    limit?: number;
    include_revision?: boolean;
  },
  signal?: AbortSignal,
): Promise<ApiRecommendationsResponse> {
  const qs = new URLSearchParams();
  if (params.handle?.trim()) qs.set('handle', params.handle.trim());
  if (params.target_rating) qs.set('target_rating', String(params.target_rating));
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.include_revision !== undefined) {
    qs.set('include_revision', String(params.include_revision));
  }
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return requestJson<ApiRecommendationsResponse>(`/api/recommendations${suffix}`, { signal });
}

// ==============================================================================
// Phase 7: Remote Sandbox Execution & Local Run History
// ==============================================================================

export function getExecutionRuntimes(signal?: AbortSignal): Promise<ApiRuntimesResponse> {
  return requestJson<ApiRuntimesResponse>('/api/execute/runtimes', { signal });
}

export function executeCode(
  payload: {
    problem_id: string;
    language: string;
    source_code: string;
    cases: ExecutionCaseInput[];
    comparison_mode: ComparisonMode;
  },
  signal?: AbortSignal,
): Promise<ApiExecutionRun> {
  return requestJson<ApiExecutionRun>('/api/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal,
  });
}

export function getRunHistory(
  problemId: string,
  signal?: AbortSignal,
): Promise<ApiRunHistoryResponse> {
  return requestJson<ApiRunHistoryResponse>(
    `/api/execute/history/${encodeURIComponent(problemId)}`,
    { signal },
  );
}

export function deleteRunHistoryItem(
  problemId: string,
  runId: string,
): Promise<{ deleted: boolean }> {
  return requestJson<{ deleted: boolean }>(
    `/api/execute/history/${encodeURIComponent(problemId)}/${encodeURIComponent(runId)}`,
    { method: 'DELETE' },
  );
}

export function clearRunHistory(problemId: string): Promise<{ deleted_count: number }> {
  return requestJson<{ deleted_count: number }>(
    `/api/execute/history/${encodeURIComponent(problemId)}`,
    { method: 'DELETE' },
  );
}

// ==============================================================================
// Phase 8: Official Codeforces OIDC Authentication & Local Session Management
// ==============================================================================

export function getAuthSession(signal?: AbortSignal): Promise<ApiAuthSession> {
  return requestJson<ApiAuthSession>('/api/auth/session', { signal });
}

export function logoutAuth(): Promise<{ logged_out: boolean; handle: string }> {
  return requestJson<{ logged_out: boolean; handle: string }>('/api/auth/logout', {
    method: 'POST',
  });
}

export function migrateLocalData(action: 'migrate' | 'dismiss'): Promise<ApiMigrationResult> {
  return requestJson<ApiMigrationResult>('/api/auth/migrate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });
}

// ==============================================================================
// Phase 9: Official Codeforces Submission Intents & Private Source Imports
// ==============================================================================

export function listSubmissionIntents(
  problemId?: string,
  signal?: AbortSignal,
): Promise<{ owner_id: string; handle: string; items: ApiSubmissionIntent[] }> {
  const qs = problemId?.trim() ? `?problem_id=${encodeURIComponent(problemId.trim())}` : '';
  return requestJson(`/api/submissions/intents${qs}`, { signal });
}

export function createSubmissionIntent(payload: {
  problem_id: string;
  language_id: string;
  source_code: string;
}): Promise<ApiSubmissionIntent> {
  return requestJson<ApiSubmissionIntent>('/api/submissions/intents', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function linkBrowserSubmissionId(
  intentId: string,
  officialSubmissionId: number,
  browserHandle?: string | null,
): Promise<ApiSubmissionIntent> {
  return requestJson<ApiSubmissionIntent>(
    `/api/submissions/intents/${encodeURIComponent(intentId)}/browser-link`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        official_submission_id: officialSubmissionId,
        browser_handle: browserHandle ?? null,
      }),
    },
  );
}

export function trackSubmissionIntent(intentId: string): Promise<ApiSubmissionIntent> {
  return requestJson<ApiSubmissionIntent>(
    `/api/submissions/intents/${encodeURIComponent(intentId)}/track`,
    { method: 'POST' },
  );
}

export function confirmSubmissionCandidate(
  intentId: string,
  officialSubmissionId: number,
): Promise<ApiSubmissionIntent> {
  return requestJson<ApiSubmissionIntent>(
    `/api/submissions/intents/${encodeURIComponent(intentId)}/confirm`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ official_submission_id: officialSubmissionId }),
    },
  );
}

export function cancelSubmissionIntent(intentId: string): Promise<ApiSubmissionIntent> {
  return requestJson<ApiSubmissionIntent>(
    `/api/submissions/intents/${encodeURIComponent(intentId)}/cancel`,
    { method: 'POST' },
  );
}

export function saveImportedSubmissionSource(payload: {
  submission_id: number;
  problem_id: string;
  contest_id: number | null;
  author_handle: string;
  programming_language: string;
  source_code: string;
  source_url: string;
}): Promise<ApiImportedSubmissionSource> {
  return requestJson<ApiImportedSubmissionSource>('/api/submissions/sources', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteImportedSubmissionSource(
  submissionId: number,
): Promise<{ deleted: boolean; submission_id: number }> {
  return requestJson(`/api/submissions/sources/${submissionId}`, { method: 'DELETE' });
}

// ==============================================================================
// Phase 10A: Gamification, Goals & Skill Tree
// ==============================================================================

export function getGamificationSummary(signal?: AbortSignal): Promise<ApiGamificationSummary> {
  return requestJson<ApiGamificationSummary>('/api/gamification', { signal });
}

export function updateGamificationGoals(
  dailyGoal: number,
  weeklyGoal: number,
): Promise<{ daily_goal: number; weekly_goal: number; updated_at: string }> {
  return requestJson('/api/gamification/goals', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ daily_goal: dailyGoal, weekly_goal: weeklyGoal }),
  });
}

export function getSkillTree(
  handle?: string | null,
  signal?: AbortSignal,
): Promise<ApiSkillTreeResponse> {
  const qs = handle?.trim() ? `?handle=${encodeURIComponent(handle.trim())}` : '';
  return requestJson<ApiSkillTreeResponse>(`/api/skill-tree${qs}`, { signal });
}
