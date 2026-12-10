import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ActiveHandleProvider } from '../hooks/useActiveHandle';
import { NotesEditor } from '../features/workspace/NotesEditor';
import { BookmarksPage } from '../features/bookmarks/BookmarksPage';
import { StudyPlansPage } from '../features/studyPlans/StudyPlansPage';
import { RevisionPage } from '../features/revision/RevisionPage';
import { RecommendationsPanel } from '../features/dashboard/RecommendationsPanel';
import { ApiProblemNote, ApiRevisionItem, ApiStudyList } from '../types';

function createPhase6FetchMock() {
  let storedNote: ApiProblemNote = {
    exists: false,
    owner_scope: 'local_private',
    problem_id: '1850E',
    content_markdown: '',
    approach: '',
    mistakes: '',
    time_complexity: '',
    space_complexity: '',
    code_snippet: '',
    created_at: null,
    updated_at: null,
  };

  let bookmarks = [
    {
      problem_id: '1850E',
      category: 'Must Revise',
      labels: ['binary-search'],
      created_at: '2026-12-10T10:00:00+00:00',
      updated_at: '2026-12-10T10:00:00+00:00',
      name: 'Cardboard for Pictures',
      contest_id: 1850,
      problem_index: 'E',
      rating: 1100,
      solved_count: 39851,
      tags: ['binary search', 'math'],
      contest_name: 'Codeforces Round 886 (Div. 4)',
      user_status: 'solved',
      user_attempts: 2,
    },
  ];

  let customLists: ApiStudyList[] = [
    {
      id: 'initial-list-1',
      owner_scope: 'local_private',
      title: 'Binary Search Warmup',
      description: 'Daily warmup set',
      category: 'Custom',
      item_count: 2,
      solved_count: 1,
      attempted_count: 0,
      completion_pct: 50,
      continue_problem_id: '1352C',
      problem_ids: ['1850E', '1352C'],
      items: [
        {
          problem_id: '1850E',
          position: 0,
          note: '',
          added_at: '2026-12-10T10:00:00+00:00',
          name: 'Cardboard for Pictures',
          contest_id: 1850,
          problem_index: 'E',
          rating: 1100,
          tags: ['binary search'],
          user_status: 'solved',
          user_attempts: 2,
        },
        {
          problem_id: '1352C',
          position: 1,
          note: '',
          added_at: '2026-12-10T10:05:00+00:00',
          name: 'K-th Not Divisible by n',
          contest_id: 1352,
          problem_index: 'C',
          rating: 1200,
          tags: ['binary search', 'math'],
          user_status: 'unsolved',
          user_attempts: 0,
        },
      ],
      created_at: '2026-12-10T10:00:00+00:00',
      updated_at: '2026-12-10T10:05:00+00:00',
    },
  ];

  let revisions: ApiRevisionItem[] = [
    {
      problem_id: '1850E',
      name: 'Cardboard for Pictures',
      contest_id: 1850,
      problem_index: 'E',
      rating: 1100,
      tags: ['binary search'],
      reason: 'solved_with_hints',
      next_revision_date: '2026-12-10',
      last_revised_at: null,
      revision_count: 0,
      completed: false,
      is_overdue: false,
      is_due_today: true,
      notes: 'Watch int128 overflow',
      created_at: '2026-12-10T10:00:00+00:00',
      updated_at: '2026-12-10T10:00:00+00:00',
      user_status: 'solved',
      user_attempts: 2,
    },
  ];

  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input.toString();
    const url = new URL(raw, 'http://127.0.0.1:5173');
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.pathname.startsWith('/api/notes/')) {
      if (method === 'GET') return new Response(JSON.stringify(storedNote), { status: 200 });
      if (method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        storedNote = {
          ...storedNote,
          ...body,
          exists: true,
          updated_at: '2026-12-10T12:00:00+00:00',
        };
        return new Response(JSON.stringify(storedNote), { status: 200 });
      }
      if (method === 'DELETE') {
        storedNote = {
          exists: false,
          owner_scope: 'local_private',
          problem_id: '1850E',
          content_markdown: '',
          approach: '',
          mistakes: '',
          time_complexity: '',
          space_complexity: '',
          code_snippet: '',
          created_at: null,
          updated_at: null,
        };
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
    }

    if (url.pathname === '/api/bookmarks/migrate' && method === 'POST') {
      const { problem_ids } = JSON.parse(String(init?.body ?? '{}'));
      let imported = 0;
      for (const pid of problem_ids as string[]) {
        if (!bookmarks.some((b) => b.problem_id === pid)) {
          imported += 1;
          bookmarks.push({
            problem_id: pid,
            category: 'General',
            labels: [],
            created_at: '2026-12-10T11:00:00+00:00',
            updated_at: '2026-12-10T11:00:00+00:00',
            name: pid === '4A' ? 'Watermelon' : pid,
            contest_id: 4,
            problem_index: 'A',
            rating: 800,
            solved_count: 750000,
            tags: ['math'],
            contest_name: 'Codeforces Beta Round 4',
            user_status: 'solved',
            user_attempts: 1,
          });
        }
      }
      return new Response(
        JSON.stringify({
          imported_count: imported,
          bookmarks: {
            owner_scope: 'local_private',
            items: bookmarks,
            total: bookmarks.length,
            all_count: bookmarks.length,
            categories: ['General', 'Must Revise'],
            labels: ['binary-search'],
          },
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/bookmarks' && method === 'GET') {
      return new Response(
        JSON.stringify({
          owner_scope: 'local_private',
          items: bookmarks,
          total: bookmarks.length,
          all_count: bookmarks.length,
          categories: Array.from(new Set(bookmarks.map((b) => b.category))),
          labels: Array.from(new Set(bookmarks.flatMap((b) => b.labels))),
        }),
        { status: 200 },
      );
    }

    if (url.pathname.startsWith('/api/bookmarks/')) {
      const pid = url.pathname.replace('/api/bookmarks/', '');
      if (method === 'PUT') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        bookmarks = bookmarks.map((b) =>
          b.problem_id === pid
            ? { ...b, category: body.category ?? b.category, labels: body.labels ?? b.labels }
            : b,
        );
        const found = bookmarks.find((b) => b.problem_id === pid);
        return new Response(JSON.stringify(found), { status: 200 });
      }
      if (method === 'DELETE') {
        bookmarks = bookmarks.filter((b) => b.problem_id !== pid);
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
    }

    if (url.pathname === '/api/study-plans') {
      return new Response(
        JSON.stringify({
          total: 1,
          handle: 'Agastya_Agarwal',
          items: [
            {
              id: 'binary-search',
              title: 'Binary Search & Monotonicity',
              subtitle: 'Search on answer ladder.',
              category: 'Algorithms',
              level: '1100 – 1600',
              estimated_hours: 9,
              topics: ['binary search'],
              disclaimer: 'Practice ladder only — does not guarantee mastery of the entire topic.',
              problem_count: 1,
              solved_count: 1,
              attempted_count: 0,
              completion_pct: 100,
              continue_problem_id: '1850E',
              items: [
                {
                  order: 1,
                  problem_id: '1850E',
                  name: 'Cardboard for Pictures',
                  rating: 1100,
                  tags: ['binary search'],
                  solved_count: 39851,
                  contest_name: 'Codeforces Round 886 (Div. 4)',
                  stage: '2. Search on Answer',
                  rationale: 'Monotone area predicate.',
                  user_status: 'solved',
                  user_attempts: 2,
                },
              ],
            },
          ],
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/lists' && method === 'GET') {
      return new Response(JSON.stringify({ owner_scope: 'local_private', items: customLists }), {
        status: 200,
      });
    }

    if (url.pathname === '/api/lists' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const created: ApiStudyList = {
        id: 'created-list-2',
        owner_scope: 'local_private',
        title: body.title,
        description: body.description ?? '',
        category: 'Custom',
        item_count: 0,
        solved_count: 0,
        attempted_count: 0,
        completion_pct: 0,
        continue_problem_id: null,
        problem_ids: [],
        items: [],
        created_at: '2026-12-10T12:00:00+00:00',
        updated_at: '2026-12-10T12:00:00+00:00',
      };
      customLists = [created, ...customLists];
      return new Response(JSON.stringify(created), { status: 200 });
    }

    if (url.pathname === '/api/lists/initial-list-1/reorder' && method === 'PUT') {
      const { problem_ids } = JSON.parse(String(init?.body ?? '{}'));
      customLists = customLists.map((l) => {
        if (l.id !== 'initial-list-1') return l;
        const reorderedItems = (problem_ids as string[])
          .map((pid, idx) => {
            const found = l.items?.find((i) => i.problem_id === pid);
            return found ? { ...found, position: idx } : null;
          })
          .filter(Boolean);
        return {
          ...l,
          problem_ids,
          items: reorderedItems as ApiStudyList['items'],
        };
      });
      return new Response(JSON.stringify(customLists.find((l) => l.id === 'initial-list-1')), {
        status: 200,
      });
    }

    if (url.pathname.startsWith('/api/lists/') && method === 'PATCH') {
      const id = url.pathname.replace('/api/lists/', '');
      const body = JSON.parse(String(init?.body ?? '{}'));
      customLists = customLists.map((l) =>
        l.id === id ? { ...l, title: body.title ?? l.title, description: body.description ?? l.description } : l,
      );
      return new Response(JSON.stringify(customLists.find((l) => l.id === id)), { status: 200 });
    }

    if (url.pathname === '/api/revisions' && method === 'GET') {
      const statusParam = url.searchParams.get('status') ?? 'all';
      const filteredRevs = revisions.filter((r) => {
        if (statusParam === 'pending') return !r.completed;
        if (statusParam === 'completed') return r.completed;
        return true;
      });
      return new Response(
        JSON.stringify({
          owner_scope: 'local_private',
          items: filteredRevs,
          summary: {
            total: revisions.length,
            pending: revisions.filter((r) => !r.completed).length,
            completed: revisions.filter((r) => r.completed).length,
            due_today_or_overdue: revisions.filter((r) => !r.completed && r.is_due_today).length,
          },
          calendar_counts: { '2026-12-10': revisions.filter((r) => !r.completed).length },
        }),
        { status: 200 },
      );
    }

    if (url.pathname.endsWith('/complete') && url.pathname.startsWith('/api/revisions/')) {
      const pid = url.pathname.replace('/api/revisions/', '').replace('/complete', '');
      revisions = revisions.map((r) =>
        r.problem_id === pid ? { ...r, completed: true, revision_count: r.revision_count + 1 } : r,
      );
      return new Response(JSON.stringify(revisions.find((r) => r.problem_id === pid)), {
        status: 200,
      });
    }

    if (url.pathname === '/api/recommendations') {
      const target = Number(url.searchParams.get('target_rating') ?? '1200');
      return new Response(
        JSON.stringify({
          handle: 'Agastya_Agarwal',
          handle_required: false,
          owner_scope: 'local_private',
          profile_summary: {
            current_rating: 1016,
            effective_target_rating: target,
            recommended_band: [900, target],
            solved_count: 82,
            unfinished_count: 3,
            weak_topics: [{ tag: 'dp', solved: 2, attempted: 4 }],
            strong_topics: [{ tag: 'math', solved: 30 }],
            recent_focus_tags: ['greedy'],
            recent_avg_rating: 1050,
          },
          items: [
            {
              problem_id: '1915F',
              name: 'Greetings',
              contest_id: 1915,
              problem_index: 'F',
              rating: 1500,
              solved_count: 24180,
              tags: ['data structures', 'sortings'],
              user_status: 'attempted',
              user_attempts: 2,
              category: 'unfinished_attempt',
              score: 92,
              reason: `Unfinished attempt toward ${target} target.`,
            },
          ],
        }),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  }) as unknown as typeof fetch;
}

describe('Phase 6 Personalised Learning & Practice', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('forcecode_active_handle_v1', 'Agastya_Agarwal');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates, previews (Markdown + KaTeX), persists across remount, and deletes personal notes', async () => {
    globalThis.fetch = createPhase6FetchMock();

    const { unmount } = render(<NotesEditor problemId="1850E" />);
    expect(await screen.findByTestId('notes-editor')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Approach & Intuition/i), {
      target: { value: 'Binary search on border width $w$.' },
    });
    fireEvent.change(screen.getByLabelText(/Time Complexity/i), {
      target: { value: 'O(n log M)' },
    });
    fireEvent.click(screen.getByLabelText('Save personal notes'));

    await waitFor(() => expect(screen.getByText(/Last edited/i)).toBeInTheDocument());
    expect(screen.getByText('Local Private')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Preview/i }));
    const preview = screen.getByTestId('notes-preview');
    expect(preview).toHaveTextContent('O(n log M)');
    expect(preview.querySelector('.katex')).toBeInTheDocument();
    unmount();

    // Remount -> note persists cleanly from API
    render(<NotesEditor problemId="1850E" />);
    expect(await screen.findByDisplayValue('O(n log M)')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Delete personal notes'));
    await waitFor(() => expect(screen.getByText('Empty note')).toBeInTheDocument());
  });

  it('migrates legacy localStorage bookmarks and filters/edits category and labels', async () => {
    window.localStorage.setItem('forcecode_bookmarks_v1', JSON.stringify(['4A']));
    globalThis.fetch = createPhase6FetchMock();

    render(
      <MemoryRouter initialEntries={['/bookmarks']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/bookmarks" element={<BookmarksPage />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cardboard for Pictures')).toBeInTheDocument();
    expect(await screen.findByText('Watermelon')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Edit bookmark 1850E'));
    fireEvent.change(screen.getByLabelText('Bookmark personal labels'), {
      target: { value: 'binary-search, favorite' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Save$/i }));

    expect(await screen.findByText('#favorite')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Search bookmarked problems'), {
      target: { value: 'Watermelon' },
    });
    expect(screen.getByText('Watermelon')).toBeInTheDocument();
    expect(screen.queryByText('Cardboard for Pictures')).not.toBeInTheDocument();
  });

  it('supports curated study plans, custom list creation, reordering, and Continue Practice', async () => {
    globalThis.fetch = createPhase6FetchMock();

    render(
      <MemoryRouter initialEntries={['/study-plans']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/study-plans" element={<StudyPlansPage />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Binary Search & Monotonicity')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /View Ladder/i }));
    expect(screen.getByText(/does not guarantee mastery/i)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Close plan details'));

    fireEvent.click(screen.getByRole('button', { name: /My Custom Lists/i }));
    expect(await screen.findByRole('heading', { name: 'Binary Search Warmup' })).toBeInTheDocument();

    // Move 1352C up so it becomes #1
    fireEvent.click(screen.getByLabelText('Move 1352C up'));
    await waitFor(() => {
      const continueLink = screen.getByRole('link', { name: /Continue Practice/i });
      expect(continueLink).toHaveAttribute('href', '/workspace/1352C');
    });

    // Create a new custom list
    fireEvent.click(screen.getByLabelText('Create custom list'));
    fireEvent.change(screen.getByLabelText('Custom list title'), {
      target: { value: 'DP Marathon' },
    });
    fireEvent.click(screen.getByRole('button', { name: /^Create List$/i }));
    expect(await screen.findByRole('heading', { name: 'DP Marathon' })).toBeInTheDocument();
  });

  it('displays Revision Queue & Calendar and Smart Recommendations', async () => {
    globalThis.fetch = createPhase6FetchMock();

    const { unmount } = render(
      <MemoryRouter initialEntries={['/revision']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/revision" element={<RevisionPage />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cardboard for Pictures')).toBeInTheDocument();
    expect(screen.getByText('Due Today')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Mark Done/i }));
    await waitFor(() =>
      expect(screen.getByText(/No revision items matching this view/i)).toBeInTheDocument(),
    );
    unmount();

    render(
      <MemoryRouter>
        <RecommendationsPanel activeHandle="Agastya_Agarwal" />
      </MemoryRouter>,
    );
    expect(await screen.findByText('Greetings')).toBeInTheDocument();
    expect(screen.getByText(/Unfinished attempt toward 1200 target/i)).toBeInTheDocument();
  });
});
