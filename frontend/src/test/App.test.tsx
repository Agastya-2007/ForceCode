import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from '../App';

const MOCK_PROBLEMS = [
  {
    problem_id: '4A',
    contest_id: 4,
    problem_index: 'A',
    name: 'Watermelon',
    problem_type: 'PROGRAMMING',
    points: null,
    rating: 800,
    solved_count: 759059,
    tags: ['brute force', 'math'],
    contest_name: 'Codeforces Beta Round 4 (Div. 2 Only)',
    contest_start_time: 1270000000,
    updated_at: '2026-12-10T08:21:48+00:00',
  },
  {
    problem_id: '1850E',
    contest_id: 1850,
    problem_index: 'E',
    name: 'Cardboard for Pictures',
    problem_type: 'PROGRAMMING',
    points: null,
    rating: 1100,
    solved_count: 39851,
    tags: ['binary search', 'math'],
    contest_name: 'Codeforces Round 886 (Div. 4)',
    contest_start_time: 1689950100,
    updated_at: '2026-12-10T08:21:48+00:00',
  },
  {
    problem_id: '1915F',
    contest_id: 1915,
    problem_index: 'F',
    name: 'Greetings',
    problem_type: 'PROGRAMMING',
    points: null,
    rating: 1500,
    solved_count: 24180,
    tags: ['data structures', 'sortings'],
    contest_name: 'Codeforces Round 918 (Div. 4)',
    contest_start_time: 1703770000,
    updated_at: '2026-12-10T08:21:48+00:00',
  },
  {
    problem_id: 'PS-Z-01',
    contest_id: null,
    problem_index: 'Z',
    name: 'Unrated Archive Problem',
    problem_type: 'PROGRAMMING',
    points: null,
    rating: null,
    solved_count: 120,
    tags: ['implementation'],
    contest_name: null,
    contest_start_time: null,
    updated_at: '2026-12-10T08:21:48+00:00',
  },
];

function createFetchMock(options?: { failProblems?: boolean; failSync?: boolean }) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr = typeof input === 'string' ? input : input.toString();
    const url = new URL(urlStr, 'http://127.0.0.1:5173');

    if (url.pathname === '/api/health') {
      return new Response(
        JSON.stringify({
          status: 'ok',
          database: 'connected',
          problems_count: 11565,
          contests_count: 2176,
          last_synced_at: '2026-12-10T08:21:48+00:00',
          sync_status: 'ok',
          sync_in_progress: false,
          last_sync_error: null,
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/tags') {
      return new Response(
        JSON.stringify({
          items: [
            { tag: 'math', count: 2900 },
            { tag: 'implementation', count: 2700 },
            { tag: 'binary search', count: 1100 },
            { tag: 'brute force', count: 1600 },
            { tag: 'data structures', count: 1500 },
          ],
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/contests') {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: 1850,
              name: 'Codeforces Round 886 (Div. 4)',
              type: 'ICPC',
              phase: 'FINISHED',
              start_time_seconds: 1689950100,
            },
          ],
          total: 1,
          limit: 25,
          offset: 0,
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/sync/problems' && init?.method === 'POST') {
      if (options?.failSync) {
        return new Response(
          JSON.stringify({ detail: { error: 'Codeforces API unavailable (HTTP 503).', rate_limited: false } }),
          { status: 503 },
        );
      }
      return new Response(
        JSON.stringify({
          status: 'ok',
          contests_synced: 2176,
          problems_imported: 11565,
          duplicates_skipped: 0,
          malformed_skipped: 0,
          unrated_count: 321,
          synced_at: '2026-12-10T09:00:00+00:00',
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/problems') {
      if (options?.failProblems) {
        return new Response(JSON.stringify({ detail: 'Backend offline' }), { status: 503 });
      }
      const search = (url.searchParams.get('search') ?? '').toLowerCase();
      const tags = url.searchParams.getAll('tags');
      const tagMode = url.searchParams.get('tag_mode') ?? 'or';
      const minRating = url.searchParams.get('min_rating');
      const maxRating = url.searchParams.get('max_rating');
      const onlyUnrated = url.searchParams.get('only_unrated') === 'true';
      const includeUnrated = url.searchParams.get('include_unrated') !== 'false';
      const sort = url.searchParams.get('sort') ?? 'solved_desc';
      const limit = Number(url.searchParams.get('limit') ?? '50');
      const offset = Number(url.searchParams.get('offset') ?? '0');

      const filtered = MOCK_PROBLEMS.filter((p) => {
        if (
          search &&
          !p.problem_id.toLowerCase().includes(search) &&
          !p.name.toLowerCase().includes(search)
        ) {
          return false;
        }
        if (tags.length > 0) {
          if (tagMode === 'and') {
            if (!tags.every((t) => p.tags.includes(t))) return false;
          } else if (!tags.some((t) => p.tags.includes(t))) {
            return false;
          }
        }
        if (onlyUnrated) {
          if (p.rating !== null) return false;
        } else {
          if (p.rating === null && !includeUnrated) return false;
          if (p.rating !== null) {
            if (minRating && p.rating < Number(minRating)) return false;
            if (maxRating && p.rating > Number(maxRating)) return false;
          }
        }
        return true;
      }).sort((a, b) => {
        if (sort === 'rating_asc') return (a.rating ?? 9999) - (b.rating ?? 9999);
        if (sort === 'rating_desc') return (b.rating ?? -1) - (a.rating ?? -1);
        if (sort === 'solved_asc') return a.solved_count - b.solved_count;
        if (sort === 'name_asc') return a.name.localeCompare(b.name);
        return b.solved_count - a.solved_count;
      });

      return new Response(
        JSON.stringify({
          items: filtered.slice(offset, offset + limit),
          total: filtered.length,
          limit,
          offset,
          synced_at: '2026-12-10T08:21:48+00:00',
          sync_status: 'ok',
        }),
        { status: 200 },
      );
    }

    if (url.pathname.startsWith('/api/problems/')) {
      const id = decodeURIComponent(url.pathname.replace('/api/problems/', '')).toLowerCase();
      const found = MOCK_PROBLEMS.find((p) => p.problem_id.toLowerCase() === id);
      if (!found) {
        return new Response(JSON.stringify({ detail: 'Problem not found' }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          ...found,
          contest: found.contest_id
            ? {
                id: found.contest_id,
                name: found.contest_name,
                type: 'ICPC',
                phase: 'FINISHED',
                start_time_seconds: found.contest_start_time,
              }
            : null,
        }),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  });
}

describe('ForceCode Phase 3 Real Problem Bank & Filters', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    document.documentElement.className = 'dark';
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('loads real problem bank metadata, unrated badge, and disables Phase 4 user status filter', async () => {
    globalThis.fetch = createFetchMock() as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByText('11,565')).toBeInTheDocument();
    expect(screen.getByText('Watermelon')).toBeInTheDocument();
    expect(screen.getByText('Cardboard for Pictures')).toBeInTheDocument();
    expect(screen.getByText('Unrated')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /User status filter unavailable until Phase 4/i })).toBeDisabled();
  });

  it('supports debounced search, multi-tag AND/OR filtering, exact rating, hide tags, and persistent bookmarks', async () => {
    globalThis.fetch = createFetchMock() as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Watermelon')).toBeInTheDocument();

    // Persistent bookmark
    const bookmarkBtn = screen.getByRole('button', { name: /bookmark watermelon/i });
    fireEvent.click(bookmarkBtn);
    expect(bookmarkBtn).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(window.localStorage.getItem('forcecode_bookmarks_v1') ?? '[]')).toContain('4A');

    // Multi-tag OR then AND toggle
    fireEvent.click(screen.getByRole('button', { name: /binary search \(1100\)/i }));
    fireEvent.click(screen.getByRole('button', { name: /brute force \(1600\)/i }));
    await waitFor(() => {
      expect(screen.getByText('2 MATCHING PROBLEMS')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /toggle multi-tag match mode/i }));
    await waitFor(() => {
      expect(screen.getByText('0 MATCHING PROBLEMS')).toBeInTheDocument();
    });

    // Reset filters restores all 4
    fireEvent.click(screen.getAllByRole('button', { name: /reset filters/i })[0]);
    await waitFor(() => {
      expect(screen.getByText('4 MATCHING PROBLEMS')).toBeInTheDocument();
    });

    // Debounced search
    const searchInput = screen.getByRole('searchbox', { name: /search problems/i });
    fireEvent.change(searchInput, { target: { value: 'Greetings' } });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 340));
    });
    await waitFor(() => {
      expect(screen.getByText('1 MATCHING PROBLEMS')).toBeInTheDocument();
      expect(screen.getByText('Greetings')).toBeInTheDocument();
    });

    // Hide tags
    fireEvent.click(screen.getByRole('button', { name: /hide tags/i }));
    expect(screen.getByText(/Tags hidden \(spoiler-free\)/i)).toBeInTheDocument();
  });

  it('shows explicit error state without falling back to sample data when backend fails', async () => {
    globalThis.fetch = createFetchMock({ failProblems: true, failSync: true }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Could not load problems from backend/i)).toBeInTheDocument();
    expect(screen.queryByText('Cardboard for Pictures')).not.toBeInTheDocument();

    // Manual sync failure preserves cache notice
    fireEvent.click(screen.getByRole('button', { name: /^Sync$/i }));
    expect(await screen.findByText(/Cached database \(11,565 problems\) remains available/i)).toBeInTheDocument();
  });

  it('navigates into a real problem workspace with honest unavailable statement state and preserves back-navigation filters', async () => {
    globalThis.fetch = createFetchMock() as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/?sort=rating_asc']}>
        <AppShell />
      </MemoryRouter>,
    );

    const problemLink = await screen.findByRole('link', { name: 'Cardboard for Pictures' });
    fireEvent.click(problemLink);

    expect(await screen.findByText('Full Problem Statement Not Imported Yet')).toBeInTheDocument();
    expect(screen.getByText(/Codeforces Round 886 \(Div\. 4\)/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Open Official Problem on Codeforces/i }),
    ).toHaveAttribute('href', 'https://codeforces.com/problemset/problem/1850/E');

    // Back to Problems link preserves query params
    const backLink = screen.getByTitle(/Back to Problems \(preserves filters & page\)/i);
    expect(backLink.getAttribute('href')).toContain('sort=rating_asc');
  });

  it('toggles dark/light mode and navigates across Dashboard and Study Plans', async () => {
    globalThis.fetch = createFetchMock() as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    await screen.findByText('Watermelon');
    fireEvent.click(screen.getByRole('button', { name: /switch to light mode/i }));
    expect(document.documentElement.classList.contains('light')).toBe(true);

    fireEvent.click(screen.getByRole('link', { name: /^Dashboard$/i }));
    expect(screen.getByText(/Performance Dashboard/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('link', { name: /^Study Plans$/i }));
    expect(screen.getByText(/Curated Study Plans & DSA Sheets/i)).toBeInTheDocument();
  });
});
