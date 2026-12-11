import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ActiveHandleProvider } from '../hooks/useActiveHandle';
import {
  StatementRenderer,
  renderSafeStatementHtml,
  sanitizeRawStatementHtml,
} from '../components/StatementRenderer';
import { WorkspacePage } from '../features/workspace/WorkspacePage';
import { ApiProblemStatement } from '../types';

const SAMPLE_STATEMENTS: Record<string, ApiProblemStatement> = {
  '4A': {
    problem_id: '4A',
    title: 'A. Watermelon',
    time_limit: '1 second',
    memory_limit: '64 megabytes',
    input_format_label: 'standard input',
    output_format_label: 'standard output',
    statement_html:
      '<p>Pete and Billy decided to buy a watermelon of weight $$$w$$$ kilos ($$$1 \\le w \\le 100$$$).</p><img src="/predownloaded/watermelon-diagram.png" alt="diagram" />',
    input_spec_html: '<p>The first line contains integer $$$w$$$.</p>',
    output_spec_html: '<p>Print YES or NO.</p>',
    notes_html: '<p>For $$$w = 8$$$, both parts can be $$$2$$$ and $$$6$$$.</p>',
    samples: [{ input: '8\n', output: 'YES\n' }],
    source_url: 'https://codeforces.com/problemset/problem/4/A',
    import_source: 'extension',
    size_bytes: 512,
    imported_at: '2026-12-10T11:00:00+00:00',
  },
  '1850E': {
    problem_id: '1850E',
    title: 'E. Cardboard for Pictures',
    time_limit: '2 seconds',
    memory_limit: '256 megabytes',
    input_format_label: 'standard input',
    output_format_label: 'standard output',
    statement_html:
      '<p>Mircea needs total cardboard area $$$\\sum_{i=1}^{n} (s_i + 2w)^2 = c$$$, where $$$s_i \\in \\mathbb{N}$$$.</p>',
    input_spec_html: '<p>Each test case gives $$$n$$$ and $$$c$$$.</p>',
    output_spec_html: '<p>Output integer $$$w$$$.</p>',
    notes_html: '<p>First case gives $$$(3+2)^2 + (2+2)^2 + (1+2)^2 = 50$$$.</p>',
    samples: [
      { input: '1\n3 50  \n3 2 1\n', output: '1\n' },
      { input: '1\n1 100\n6\n', output: '2\n' },
    ],
    source_url: 'https://codeforces.com/problemset/problem/1850/E',
    import_source: 'extension',
    size_bytes: 820,
    imported_at: '2026-12-10T11:05:00+00:00',
  },
  '102961U': {
    problem_id: '102961U',
    title: 'U. Factory Machines',
    time_limit: '1 second',
    memory_limit: '512 megabytes',
    input_format_label: 'standard input',
    output_format_label: 'standard output',
    statement_html:
      '<p>Find the minimum time needed to make $$$t$$$ products across $$$n$$$ machines.</p><table><thead><tr><th>Machine</th><th>Rate</th></tr></thead><tbody><tr><td>1</td><td>3</td></tr></tbody></table>',
    input_spec_html: '<p>First line contains $$$n$$$ and $$$t$$$.</p>',
    output_spec_html: '<p>Print one integer: minimum time.</p>',
    notes_html: null,
    samples: [
      { input: '3 7\n3 2 5\n', output: '8\n' },
      { input: '2 4\n1 2\n', output: '3\n' },
    ],
    source_url: 'https://codeforces.com/gym/102961/problem/U',
    import_source: 'companion',
    size_bytes: 640,
    imported_at: '2026-12-10T11:10:00+00:00',
  },
};

function createWorkspaceFetchMock(initialStatements: Record<string, ApiProblemStatement | null>) {
  const store: Record<string, ApiProblemStatement | null> = { ...initialStatements };

  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input.toString();
    const url = new URL(raw, 'http://127.0.0.1:5173');
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.pathname === '/api/statements/stats') {
      const cached = Object.values(store).filter(Boolean) as ApiProblemStatement[];
      return new Response(
        JSON.stringify({
          cached_count: cached.length,
          total_bytes: cached.reduce((acc, s) => acc + s.size_bytes, 0),
        }),
        { status: 200 },
      );
    }

    if (url.pathname.startsWith('/api/problems/') && url.pathname.endsWith('/statement')) {
      const id = decodeURIComponent(
        url.pathname.replace('/api/problems/', '').replace('/statement', ''),
      ).toUpperCase();

      if (method === 'GET') {
        const stmt = store[id];
        if (!stmt) {
          return new Response(JSON.stringify({ detail: 'Not imported yet' }), { status: 404 });
        }
        return new Response(JSON.stringify(stmt), { status: 200 });
      }

      if (method === 'POST') {
        const body = JSON.parse(String(init?.body ?? '{}'));
        const saved: ApiProblemStatement = {
          problem_id: id,
          title: body.title ?? id,
          time_limit: body.time_limit ?? null,
          memory_limit: body.memory_limit ?? null,
          input_format_label: body.input_format_label ?? null,
          output_format_label: body.output_format_label ?? null,
          statement_html: body.statement_html,
          input_spec_html: body.input_spec_html ?? null,
          output_spec_html: body.output_spec_html ?? null,
          notes_html: body.notes_html ?? null,
          samples: body.samples ?? [],
          source_url: body.source_url,
          import_source: body.import_source ?? 'manual',
          size_bytes: JSON.stringify(body).length,
          imported_at: '2026-12-10T11:30:00+00:00',
        };
        store[id] = saved;
        return new Response(JSON.stringify(saved), { status: 200 });
      }

      if (method === 'DELETE') {
        store[id] = null;
        return new Response(JSON.stringify({ deleted: true, problem_id: id }), { status: 200 });
      }
    }

    if (url.pathname.startsWith('/api/problems/')) {
      const id = decodeURIComponent(url.pathname.replace('/api/problems/', '')).toUpperCase();
      const problemMap: Record<string, { name: string; contestId: number; index: string; rating: number | null; contestName: string }> = {
        '4A': { name: 'Watermelon', contestId: 4, index: 'A', rating: 800, contestName: 'Codeforces Beta Round 4' },
        '1850E': { name: 'Cardboard for Pictures', contestId: 1850, index: 'E', rating: 1100, contestName: 'Codeforces Round 886 (Div. 4)' },
        '102961U': { name: 'Factory Machines', contestId: 102961, index: 'U', rating: null, contestName: 'CSES Sorting and Searching (Gym)' },
      };
      const meta = problemMap[id];
      if (!meta) {
        return new Response(JSON.stringify({ detail: 'Problem not found' }), { status: 404 });
      }
      return new Response(
        JSON.stringify({
          problem_id: id,
          contest_id: meta.contestId,
          problem_index: meta.index,
          name: meta.name,
          problem_type: 'PROGRAMMING',
          points: null,
          rating: meta.rating,
          solved_count: 15000,
          tags: ['math', 'binary search'],
          contest_name: meta.contestName,
          contest_start_time: 1689950100,
          user_status: null,
          user_attempts: null,
          updated_at: '2026-12-10T08:21:48+00:00',
          contest: {
            id: meta.contestId,
            name: meta.contestName,
            type: 'ICPC',
            phase: 'FINISHED',
            start_time_seconds: 1689950100,
          },
        }),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  }) as unknown as typeof fetch;
}

describe('Phase 5 Integrated Problem Statements', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sanitizes XSS payloads, rewrites relative CF diagram URLs, and renders KaTeX equations and tables', () => {
    const dirtyHtml = `
      <p>Compute <span class="tex-span">$$$\\sum_{i=1}^{n} \\frac{\\alpha^2}{x_i} \\le \\mathbb{N}$$$</span>.</p>
      <p>Inline math: \\(a_1 + b^2\\)</p>
      <img src="/predownloaded/sample-diagram.png" onerror="alert(1)" alt="Graph" />
      <a href="javascript:alert(2)">Bad Link</a>
      <script>window.__xss = true;</script>
      <iframe src="https://evil.example"></iframe>
      <table><thead><tr><th>n</th><th>ans</th></tr></thead><tbody><tr><td>3</td><td>8</td></tr></tbody></table>
    `;

    const sanitized = sanitizeRawStatementHtml(dirtyHtml);
    expect(sanitized).not.toContain('<script');
    expect(sanitized).not.toContain('<iframe');
    expect(sanitized).not.toContain('onerror');
    expect(sanitized).not.toContain('javascript:');
    expect(sanitized).toContain('https://codeforces.com/predownloaded/sample-diagram.png');

    const rendered = renderSafeStatementHtml(dirtyHtml);
    expect(rendered).toContain('class="katex"');

    const { container } = render(<StatementRenderer html={dirtyHtml} />);
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://codeforces.com/predownloaded/sample-diagram.png');
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(container.querySelector('table')).toBeInTheDocument();
    expect(container.querySelectorAll('.katex').length).toBeGreaterThanOrEqual(2);
  });

  it('renders cached statements for 4A (with image), 1850E (with math + exact whitespace), and 102961U (Gym + multi-sample)', async () => {
    globalThis.fetch = createWorkspaceFetchMock(SAMPLE_STATEMENTS);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/workspace/4A']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    const stmt4A = await screen.findByTestId('integrated-statement');
    expect(stmt4A).toHaveTextContent('Pete and Billy decided to buy a watermelon');
    expect(stmt4A.querySelector('img')?.getAttribute('src')).toBe(
      'https://codeforces.com/predownloaded/watermelon-diagram.png',
    );
    expect(stmt4A.querySelectorAll('.katex').length).toBeGreaterThan(0);
    unmount();

    const { unmount: unmountE } = render(
      <MemoryRouter initialEntries={['/workspace/1850E']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    const stmt1850E = await screen.findByTestId('integrated-statement');
    expect(stmt1850E).toHaveTextContent('Mircea needs total cardboard area');
    expect(stmt1850E.querySelectorAll('.katex').length).toBeGreaterThan(0);

    // Exact whitespace preservation (trailing spaces + newlines)
    const samplePre = stmt1850E.querySelector('pre');
    expect(samplePre?.textContent).toBe('1\n3 50  \n3 2 1\n');

    // Run is enabled in Phase 7; Submit must remain disabled until Phase 9
    expect(screen.getByRole('button', { name: /^Run$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /submit/i })).toBeDisabled();
    unmountE();

    // 102961U Gym problem with multi-sample console and custom cases
    render(
      <MemoryRouter initialEntries={['/workspace/102961U']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    const stmtGym = await screen.findByTestId('integrated-statement');
    expect(stmtGym).toHaveTextContent('Find the minimum time needed to make');
    expect(stmtGym.querySelector('table')).toBeInTheDocument();

    // Test Case Console tabs Case 1 / Case 2 / Load into Custom / Add Custom
    const case2Tab = screen.getByRole('tab', { name: 'Case 2' });
    fireEvent.click(case2Tab);
    expect(screen.getAllByText(/1 2/).length).toBeGreaterThanOrEqual(2);

    fireEvent.click(screen.getByRole('button', { name: 'Load into Custom' }));
    const customInput = screen.getByLabelText('Custom test input') as HTMLTextAreaElement;
    expect(customInput.value).toBe('2 4\n1 2\n');

    fireEvent.click(screen.getByLabelText('Add custom test case'));
    const customInput2 = screen.getByLabelText('Custom test input') as HTMLTextAreaElement;
    fireEvent.change(customInput2, { target: { value: '1 10\n5\n' } });
    expect(customInput2.value).toBe('1 10\n5\n');
  });

  it('imports statements via extension bridge, handles extension errors, supports clear cache & manual fallback', async () => {
    globalThis.fetch = createWorkspaceFetchMock({ '1850E': null });

    const postedRequests: Array<{ requestId: string; problemId: string }> = [];
    const postSpy = vi.spyOn(window, 'postMessage').mockImplementation((message: unknown) => {
      if (
        message &&
        typeof message === 'object' &&
        (message as Record<string, unknown>).source === 'forcecode-web' &&
        (message as Record<string, unknown>).type === 'FORCECODE_IMPORT_PROBLEM'
      ) {
        const msg = message as { requestId: string; problemId: string };
        postedRequests.push({ requestId: msg.requestId, problemId: msg.problemId });
      }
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

    expect(await screen.findByText(/Load Problem Statement into ForceCode/i)).toBeInTheDocument();

    // Simulate ForceCode Companion extension announcing readiness
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window,
          data: {
            source: 'forcecode-extension',
            type: 'FORCECODE_EXTENSION_READY',
            version: '0.1.0',
          },
        }),
      );
    });

    const loadExtBtn = await screen.findByRole('button', { name: /Load Statement via Extension/i });
    fireEvent.click(loadExtBtn);

    await waitFor(() => expect(postedRequests).toHaveLength(1));
    expect(postedRequests[0].problemId).toBe('1850E');

    // First simulate extension error (e.g., Cloudflare gate)
    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window,
          data: {
            source: 'forcecode-extension',
            type: 'FORCECODE_IMPORT_RESULT',
            requestId: postedRequests[0].requestId,
            ok: false,
            error: 'Codeforces security check detected. Complete verification in browser tab.',
          },
        }),
      );
    });

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Codeforces security check detected. Complete verification in browser tab.',
    );

    // Retry extension import and succeed
    fireEvent.click(screen.getByRole('button', { name: /Load Statement via Extension/i }));
    await waitFor(() => expect(postedRequests).toHaveLength(2));

    act(() => {
      window.dispatchEvent(
        new MessageEvent('message', {
          origin: window.location.origin,
          source: window,
          data: {
            source: 'forcecode-extension',
            type: 'FORCECODE_IMPORT_RESULT',
            requestId: postedRequests[1].requestId,
            ok: true,
            statement: SAMPLE_STATEMENTS['1850E'],
          },
        }),
      );
    });

    expect(await screen.findByTestId('integrated-statement')).toHaveTextContent(
      'Mircea needs total cardboard area',
    );

    // Clear cached statement -> falls back cleanly to import prompt
    fireEvent.click(screen.getByLabelText('Delete cached statement'));
    expect(await screen.findByText(/Load Problem Statement into ForceCode/i)).toBeInTheDocument();

    // Test manual fallback import
    fireEvent.click(screen.getByRole('button', { name: /Manual \/ Companion Import/i }));
    fireEvent.change(screen.getByLabelText('Statement text'), {
      target: { value: 'Manual imported problem text with $n \\le 100$.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save to Local Cache/i }));

    expect(await screen.findByTestId('integrated-statement')).toHaveTextContent(
      'Manual imported problem text',
    );

    postSpy.mockRestore();
  });
});
