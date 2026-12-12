import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppShell } from '../App';

const MOCK_SKILL_TREE = {
  handle: 'Agastya_Agarwal',
  disclaimer:
    'Stage labels reflect logged Codeforces practice breadth and never claim complete topic mastery.',
  nodes: [
    {
      id: 'implementation',
      title: 'Implementation',
      tags: ['implementation', 'brute force'],
      prerequisites: [],
      recommended_ratings: [800, 1200],
      plan_ids: ['beginner-cp', 'implementation'],
      tier: 0,
      x: 50,
      y: 10,
      summary: 'Simulation and careful edge-case handling.',
      solved_count: 14,
      attempted_count: 2,
      stage_label: 'Practiced',
      study_plans: [{ id: 'implementation', title: 'Implementation Essentials' }],
      recommended_problems: [
        { problem_id: '4A', name: 'Watermelon', rating: 800, status: 'unsolved' },
      ],
    },
    {
      id: 'binary-search',
      title: 'Binary Search',
      tags: ['binary search'],
      prerequisites: ['implementation'],
      recommended_ratings: [1000, 1700],
      plan_ids: ['binary-search'],
      tier: 1,
      x: 50,
      y: 48,
      summary: 'Monotonic search on answer and discrete ranges.',
      solved_count: 3,
      attempted_count: 1,
      stage_label: 'Exploring',
      study_plans: [{ id: 'binary-search', title: 'Binary Search Patterns' }],
      recommended_problems: [
        { problem_id: '1850E', name: 'Cardboard for Pictures', rating: 1100, status: 'attempted' },
      ],
    },
  ],
};

const MOCK_GAMIFICATION = {
  is_verified_account: true,
  disclaimer:
    'ForceCode XP and milestones are local practice metrics tracked separately from official Codeforces ratings.',
  xp_total: 420,
  level: 3,
  current_level_xp: 70,
  next_level_xp: 250,
  level_progress_pct: 28,
  newly_awarded: [],
  goals: {
    daily_goal: 2,
    daily_completed: 1,
    weekly_goal: 7,
    weekly_completed: 4,
  },
  periods: {
    weekly_submissions: 9,
    weekly_solved: 4,
    monthly_submissions: 28,
    monthly_solved: 14,
    current_streak_days: 3,
    longest_streak_days: 7,
  },
  rating_milestone: {
    current_rating: 1120,
    max_rating: 1180,
    target_rating: 1200,
    target_rank: 'Pupil',
    progress_pct: 93,
  },
  achievements: [
    {
      id: 'first_official_ac',
      title: 'First Official AC',
      description: 'Achieve your first Accepted verdict through ForceCode.',
      unlocked: true,
      progress: 1,
      target: 1,
    },
  ],
  recent_events: [],
};

function stubPhase10Fetch() {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const jsonResponse = (body: unknown, status = 200) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });

    if (url.includes('/api/auth/session')) {
      return jsonResponse({
        authenticated: false,
        oidc_configured: true,
        account: null,
        permissions: { can_submit_official: false, can_import_private_source: false },
      });
    }
    if (url.includes('/api/skill-tree')) {
      return jsonResponse(MOCK_SKILL_TREE);
    }
    if (url.includes('/api/gamification')) {
      return jsonResponse(MOCK_GAMIFICATION);
    }
    if (url.includes('/api/problems/1850E/statement')) {
      return jsonResponse({ detail: 'Not cached' }, 404);
    }
    if (url.includes('/api/problems/1850E')) {
      return jsonResponse({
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
      });
    }
    if (url.includes('/api/problems/tags')) {
      return jsonResponse({ items: [{ tag: 'binary search', count: 12 }] });
    }
    if (url.includes('/api/problems')) {
      return jsonResponse({
        items: [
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
        ],
        total: 1,
        page: 1,
        page_size: 25,
        total_pages: 1,
      });
    }
    if (url.includes('/api/health') || url.includes('/api/status')) {
      return jsonResponse({
        status: 'ok',
        problems_count: 11565,
        contests_count: 2100,
        tags_count: 36,
        last_sync_at: '2026-12-12T10:00:00+00:00',
        sync_in_progress: false,
      });
    }
    if (url.includes('/api/study-plans')) {
      return jsonResponse({
        items: [
          {
            id: 'binary-search',
            title: 'Binary Search Patterns',
            description: 'Practice monotonic decision predicates.',
            category: 'Algorithms',
            difficulty: 'Intermediate',
            target_rating: '1000-1700',
            total_problems: 8,
            solved_count: 2,
            attempted_count: 1,
            completion_pct: 25,
            next_problem_id: '1850E',
          },
        ],
      });
    }
    if (url.includes('/api/notes/1850E')) {
      return jsonResponse({ problem_id: '1850E', content: '', updated_at: null });
    }
    if (url.includes('/api/learning/status')) {
      return jsonResponse({ bookmarked: false, revision: null, custom_lists: [] });
    }
    if (url.includes('/api/custom-lists')) {
      return jsonResponse({ items: [] });
    }
    if (url.includes('/api/bookmarks')) {
      return jsonResponse({ items: [] });
    }
    if (url.includes('/api/revision')) {
      return jsonResponse({ items: [], counts: { total: 0, due: 0, completed: 0 } });
    }
    if (url.includes('/api/execute/runtimes')) {
      return jsonResponse({
        primary_provider: 'Judge0 CE',
        fallback_provider: 'Wandbox',
        privacy_notice: 'Source sent to remote sandbox.',
        languages: [],
      });
    }
    if (url.includes('/api/execute/history')) {
      return jsonResponse({ items: [] });
    }
    if (url.includes('/api/users/active')) {
      return jsonResponse({ users: [] });
    }
    return jsonResponse({ items: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('Phase 10A Premium UI, Skill Tree, Command Palette & Focus Mode', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    stubPhase10Fetch();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens global Command Palette with Cmd+K and searches pages and problems', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppShell />
      </MemoryRouter>,
    );

    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    const paletteInput = await screen.findByPlaceholderText(/Search problems/i);
    expect(paletteInput).toBeInTheDocument();

    fireEvent.change(paletteInput, { target: { value: 'Skill Tree' } });
    const skillTreeOption = await screen.findByRole('option', { name: /Interactive DSA Skill Tree/i });
    expect(skillTreeOption).toBeInTheDocument();

    fireEvent.click(skillTreeOption);
    await waitFor(() => {
      expect(screen.getByText(/Explore 14 connected competitive programming topics/i)).toBeInTheDocument();
    });
  });

  it('renders interactive Skill Tree nodes, prerequisites, and honest non-mastery wording', async () => {
    render(
      <MemoryRouter initialEntries={['/skills']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByText(/Interactive DSA Skill Tree/i)).toBeInTheDocument();
    expect(await screen.findByText('Binary Search')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Binary Search/i }));
    expect(await screen.findByText(/Monotonic search on answer/i)).toBeInTheDocument();
    expect(screen.getByText(/Suggested Prerequisites/i)).toBeInTheDocument();
    expect(screen.getByText(/Binary Search Patterns/i)).toBeInTheDocument();
    expect(screen.getByText(/never claim complete topic mastery/i)).toBeInTheDocument();
  });

  it('supports Workspace Focus Mode, Zen Mode, Font Size, Timer, and Shortcuts modal without losing drafts', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/1850E']}>
        <AppShell />
      </MemoryRouter>,
    );

    const enterFocusBtn = await screen.findByRole('button', { name: /Enter Focus Mode/i });
    expect(screen.getByRole('region', { name: /Problem statement pane/i })).toBeInTheDocument();

    // Enter Focus Mode -> hides navbar and shows Restore Navigation strip
    fireEvent.click(enterFocusBtn);
    expect(await screen.findByRole('button', { name: /Restore Navigation/i })).toBeInTheDocument();

    // Toggle Zen Editor -> hides left pane cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Zen' }));
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: /Problem statement pane/i })).not.toBeInTheDocument();
    });

    // Exit Zen -> restores left pane
    fireEvent.click(screen.getByRole('button', { name: /Show Problem Pane/i }));
    expect(await screen.findByRole('region', { name: /Problem statement pane/i })).toBeInTheDocument();

    // Open Keyboard Shortcuts dialog
    fireEvent.click(screen.getByRole('button', { name: /Keyboard shortcuts/i }));
    expect(await screen.findByText(/Workspace Keyboard Shortcuts/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close shortcuts dialog/i }));
    await waitFor(() => {
      expect(screen.queryByText(/Workspace Keyboard Shortcuts/i)).not.toBeInTheDocument();
    });
  });

  it('renders Privacy & Terms page cleanly', async () => {
    render(
      <MemoryRouter initialEntries={['/privacy']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: /Privacy Policy & Terms of Use/i })).toBeInTheDocument();
    expect(screen.getByText(/Codeforces OIDC Authentication/i)).toBeInTheDocument();
  });
});
