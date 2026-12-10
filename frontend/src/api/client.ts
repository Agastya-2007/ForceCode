import {
  ApiContestsResponse,
  ApiHealthResponse,
  ApiProblemDetail,
  ApiProblemsResponse,
  ApiProblemStatement,
  ApiStatementCacheStats,
  ApiSyncResponse,
  ApiTagItem,
  ApiUserDashboard,
  ApiUserSubmissionsResponse,
  ApiUserSyncResponse,
  ProblemSortOption,
  ProblemStatus,
  SampleTestCase,
  StatementImportSource,
} from '../types';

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
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        Accept: 'application/json',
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
