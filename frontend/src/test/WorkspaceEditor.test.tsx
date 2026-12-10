import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import {
  indentLess,
  indentMore,
  insertNewlineAndIndent,
  isolateHistory,
  redo,
  toggleComment,
  undo,
} from '@codemirror/commands';
import { insertBracket } from '@codemirror/autocomplete';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ActiveHandleProvider } from '../hooks/useActiveHandle';
import {
  createBaseEditorExtensions,
  getLanguageExtension,
} from '../components/CodeEditor';
import {
  createSubmissionSnapshot,
  getSubmissionSnapshotById,
} from '../services/submissionStore';
import { WorkspacePage } from '../features/workspace/WorkspacePage';

function mountTestEditor(
  doc: string,
  language: 'cpp20' | 'python3' | 'java21',
  indentSize: 2 | 4 = 4,
  anchor?: number,
) {
  const parent = document.createElement('div');
  document.body.appendChild(parent);
  const state = EditorState.create({
    doc,
    selection: { anchor: anchor ?? doc.length },
    extensions: [
      ...createBaseEditorExtensions({
        indentSize,
        readOnly: false,
        ariaLabel: 'Test editor',
      }),
      getLanguageExtension(language),
    ],
  });
  const view = new EditorView({ state, parent });
  return {
    view,
    cleanup: () => {
      view.destroy();
      parent.remove();
    },
  };
}

describe('CodeMirror 6 Editor Capabilities', () => {
  it('auto-indents after C++ opening brace, inherits indent, and dedents closing brace', () => {
    const { view, cleanup } = mountTestEditor('int main() {', 'cpp20', 4);
    try {
      insertNewlineAndIndent(view);
      expect(view.state.doc.toString()).toBe('int main() {\n    ');

      view.dispatch({
        changes: { from: view.state.doc.length, insert: 'int x = 1;' },
        selection: { anchor: view.state.doc.length + 10 },
      });
      insertNewlineAndIndent(view);
      expect(view.state.doc.toString()).toBe('int main() {\n    int x = 1;\n    ');

      const pos = view.state.doc.length;
      view.dispatch({
        changes: { from: pos, insert: '}' },
        selection: { anchor: pos + 1 },
        userEvent: 'input.type',
      });
      expect(view.state.doc.toString()).toBe('int main() {\n    int x = 1;\n}');
    } finally {
      cleanup();
    }
  });

  it('auto-indents Python after colon with configurable indent size (4 and 2 spaces)', () => {
    const fourSpace = mountTestEditor('def solve():', 'python3', 4);
    try {
      insertNewlineAndIndent(fourSpace.view);
      expect(fourSpace.view.state.doc.toString()).toBe('def solve():\n    ');
    } finally {
      fourSpace.cleanup();
    }

    const twoSpace = mountTestEditor('if True:', 'python3', 2);
    try {
      insertNewlineAndIndent(twoSpace.view);
      expect(twoSpace.view.state.doc.toString()).toBe('if True:\n  ');
    } finally {
      twoSpace.cleanup();
    }
  });

  it('supports Tab/Shift+Tab indentation, Cmd+/ comment toggle, bracket closing, and Undo/Redo', () => {
    const { view, cleanup } = mountTestEditor('int x = 5;', 'cpp20', 4, 0);
    try {
      indentMore(view);
      expect(view.state.doc.toString()).toBe('    int x = 5;');

      indentLess(view);
      expect(view.state.doc.toString()).toBe('int x = 5;');

      toggleComment(view);
      expect(view.state.doc.toString()).toBe('// int x = 5;');

      view.dispatch({ annotations: isolateHistory.of('full') });
      toggleComment(view);
      expect(view.state.doc.toString()).toBe('int x = 5;');

      undo(view);
      expect(view.state.doc.toString()).toBe('// int x = 5;');
      redo(view);
      expect(view.state.doc.toString()).toBe('int x = 5;');

      const endPos = view.state.doc.length;
      view.dispatch({ selection: { anchor: endPos } });
      const trBracket = insertBracket(view.state, '(');
      if (trBracket) view.dispatch(trBracket);
      expect(view.state.doc.toString()).toBe('int x = 5;()');

      const trQuote = insertBracket(view.state, '"');
      if (trQuote) view.dispatch(trQuote);
      expect(view.state.doc.toString()).toBe('int x = 5;("")');
    } finally {
      cleanup();
    }
  });
});

describe('Submission Snapshots & Workspace Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('forcecode_active_handle_v1', 'Agastya_Agarwal');
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const urlStr = typeof input === 'string' ? input : input.toString();
      const url = new URL(urlStr, 'http://127.0.0.1:5173');

      if (url.pathname === '/api/statements/stats') {
        return new Response(
          JSON.stringify({
            cached_count: 0,
            total_bytes: 0,
          }),
          { status: 200 },
        );
      }

      if (url.pathname.startsWith('/api/problems/') && url.pathname.endsWith('/statement')) {
        return new Response(
          JSON.stringify({ detail: 'Problem statement not imported into local cache yet.' }),
          { status: 404 },
        );
      }

      if (url.pathname.startsWith('/api/problems/102961U')) {
        return new Response(
          JSON.stringify({
            problem_id: '102961U',
            contest_id: 102961,
            problem_index: 'U',
            name: 'Factory Machines',
            problem_type: 'GYM',
            points: null,
            rating: null,
            solved_count: 0,
            tags: [],
            contest_name: 'Codeforces Gym #102961',
            contest_start_time: null,
            user_status: 'solved',
            user_attempts: 1,
            updated_at: '',
            contest: {
              id: 102961,
              name: 'Codeforces Gym #102961',
              type: 'GYM',
              phase: null,
              start_time_seconds: null,
            },
          }),
          { status: 200 },
        );
      }

      if (url.pathname.startsWith('/api/problems/')) {
        return new Response(
          JSON.stringify({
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
            user_status: 'solved',
            user_attempts: 2,
            updated_at: '2026-12-10T08:21:48+00:00',
            contest: {
              id: 1850,
              name: 'Codeforces Round 886 (Div. 4)',
              type: 'ICPC',
              phase: 'FINISHED',
              start_time_seconds: 1689950100,
            },
          }),
          { status: 200 },
        );
      }

      if (url.pathname === '/api/users/Agastya_Agarwal/submissions') {
        return new Response(
          JSON.stringify({
            handle: 'Agastya_Agarwal',
            is_verified: false,
            auth_mode: 'public_lookup',
            items: [
              {
                submission_id: 289389014,
                problem_id: '1850E',
                contest_id: 1850,
                problem_index: 'E',
                problem_name: 'Cardboard for Pictures',
                problem_rating: 1100,
                tags: ['binary search'],
                programming_language: 'GNU C++20 (64)',
                verdict: 'TIME_LIMIT_EXCEEDED',
                testset: 'TESTS',
                passed_test_count: 7,
                time_consumed_millis: 3000,
                memory_consumed_bytes: 4300800,
                creation_time_seconds: 1765350000,
                source_origin: 'codeforces_historical',
                source_code: null,
              },
            ],
            total: 1,
            limit: 50,
            offset: 0,
          }),
          { status: 200 },
        );
      }

      if (url.pathname === '/api/users/Agastya_Agarwal/dashboard') {
        return new Response(
          JSON.stringify({
            profile: { handle: 'Agastya_Agarwal', rating: 1016, is_verified: false, auth_mode: 'public_lookup', sync_status: 'ok' },
            summary: { total_solved: 82, total_attempted: 31, total_submissions: 214, accepted_submissions: 83, acceptance_rate: 38.8, current_streak_days: 0, longest_streak_days: 6, contests_count: 10 },
            rating_history: [],
            heatmap: [],
            topic_stats: [],
            difficulty_stats: [],
            rating_distribution: [],
            recent_submissions: [],
          }),
          { status: 200 },
        );
      }

      return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
    }) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps ForceCode submission snapshots immutable when active draft changes', () => {
    const originalCode = '#include <iostream>\nint main() { return 0; }\n';
    const snapshot = createSubmissionSnapshot({
      id: 999001,
      contestId: 1850,
      problemId: '1850E',
      problemIndex: 'E',
      problemName: 'Cardboard for Pictures',
      language: 'GNU C++20 (64)',
      languageId: 'cpp20',
      verdict: 'OK',
      timeMs: 46,
      memoryBytes: 1048576,
      passedTestCount: 18,
      sourceCode: originalCode,
    });

    expect(Object.isFrozen(snapshot)).toBe(true);
    window.localStorage.setItem('fc_draft_1850E_cpp20', 'int edited = 42;');

    const stored = getSubmissionSnapshotById(999001);
    expect(stored?.source_code).toBe(originalCode);
    expect(stored?.source_code).not.toBe('int edited = 42;');
  });

  it('displays real synced Codeforces submissions and immutable snapshots in Workspace without fabricating source code', async () => {
    createSubmissionSnapshot({
      id: 999002,
      contestId: 1850,
      problemId: '1850E',
      problemIndex: 'E',
      problemName: 'Cardboard for Pictures',
      language: 'GNU C++20 (64)',
      languageId: 'cpp20',
      verdict: 'OK',
      timeMs: 46,
      memoryBytes: 1048576,
      passedTestCount: 18,
      sourceCode: 'int main() { return 42; }\n',
    });

    render(
      <MemoryRouter initialEntries={['/workspace/1850E']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cardboard for Pictures')).toBeInTheDocument();
    expect(screen.getByText(/Your attempts: 2/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /Submissions/i }));

    // ForceCode immutable snapshot
    fireEvent.click(await screen.findByRole('button', { name: /#999002/i }));
    expect(screen.getByTestId('submission-detail-view')).toBeInTheDocument();
    expect(screen.getByText('Immutable ForceCode Snapshot')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Restore to Editor/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Restored snapshot/i);
    expect(window.localStorage.getItem('fc_draft_1850E_cpp20')).toBe('int main() { return 42; }\n');

    // Historical Codeforces submission without fabricated source
    fireEvent.click(screen.getByRole('button', { name: /Back to Submissions/i }));
    fireEvent.click(screen.getByRole('button', { name: /#289389014/i }));
    expect(screen.getByText(/Source Code Unavailable via Official API/i)).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Open Submission on Codeforces/i }),
    ).toHaveAttribute('href', 'https://codeforces.com/contest/1850/submission/289389014');
  });

  it('builds a valid Codeforces Gym URL for non-catalog Gym problems in Workspace', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/102961U']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Factory Machines')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /Open Official Problem on Codeforces/i }),
    ).toHaveAttribute('href', 'https://codeforces.com/gym/102961/problem/U');
  });
});
