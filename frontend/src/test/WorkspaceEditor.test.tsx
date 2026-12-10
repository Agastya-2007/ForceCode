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

      // Type a statement and press Enter -> inherits 4-space indentation
      view.dispatch({
        changes: { from: view.state.doc.length, insert: 'int x = 1;' },
        selection: { anchor: view.state.doc.length + 10 },
      });
      insertNewlineAndIndent(view);
      expect(view.state.doc.toString()).toBe('int main() {\n    int x = 1;\n    ');

      // Typing closing brace via input.type triggers indentOnInput -> dedents to column 0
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

      // Isolate history boundary so rapid synchronous test commands don't coalesce
      view.dispatch({ annotations: isolateHistory.of('full') });
      toggleComment(view);
      expect(view.state.doc.toString()).toBe('int x = 5;');

      undo(view);
      expect(view.state.doc.toString()).toBe('// int x = 5;');
      redo(view);
      expect(view.state.doc.toString()).toBe('int x = 5;');

      // Automatic bracket and quote closing via @codemirror/autocomplete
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
    globalThis.fetch = vi.fn(async () =>
      new Response(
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
      ),
    ) as unknown as typeof fetch;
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
      problemName: 'Cardboard for Pictures',
      language: 'GNU C++20 (64)',
      languageId: 'cpp20',
      verdict: 'OK',
      timeMs: 46,
      memoryKb: 1024,
      passedTestCount: 18,
      totalTestCount: 18,
      sourceCode: originalCode,
      isDemoData: true,
    });

    expect(Object.isFrozen(snapshot)).toBe(true);
    // Simulate active editor draft changing independently
    window.localStorage.setItem('fc_draft_1850E_cpp20', 'int edited = 42;');

    const stored = getSubmissionSnapshotById(999001);
    expect(stored?.sourceCode).toBe(originalCode);
    expect(stored?.sourceCode).not.toBe('int edited = 42;');
  });

  it('opens submission detail view, restores immutable snapshot, and handles missing CF historical source honestly', async () => {
    render(
      <MemoryRouter initialEntries={['/workspace/1850E']}>
        <Routes>
          <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cardboard for Pictures')).toBeInTheDocument();

    // Switch to Submissions tab
    fireEvent.click(screen.getByRole('tab', { name: /Submissions/i }));
    expect(screen.getByText(/Demonstration Submissions:/i)).toBeInTheDocument();

    // Click ForceCode snapshot submission (#289401221)
    fireEvent.click(screen.getByRole('button', { name: /#289401221/i }));
    expect(screen.getByTestId('submission-detail-view')).toBeInTheDocument();
    expect(screen.getByText('18 / 18 passed')).toBeInTheDocument();
    expect(screen.getByText('Immutable ForceCode Snapshot')).toBeInTheDocument();

    // Restore snapshot into editor without changing the snapshot
    fireEvent.click(screen.getByRole('button', { name: /Restore to Editor/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Restored snapshot/i);
    expect(window.localStorage.getItem('fc_draft_1850E_cpp20')).toContain('__int128 sum = 0;');

    // Go back and click historical CF submission (#289389014) without fabricated source
    fireEvent.click(screen.getByRole('button', { name: /Back to Submissions/i }));
    fireEvent.click(screen.getByRole('button', { name: /#289389014/i }));
    expect(screen.getByText(/Source Code Unavailable via Official API/i)).toBeInTheDocument();
    const cfLink = screen.getByRole('link', { name: /Open Submission on Codeforces/i });
    expect(cfLink).toHaveAttribute(
      'href',
      'https://codeforces.com/contest/1742/submission/289389014',
    );
  });
});
