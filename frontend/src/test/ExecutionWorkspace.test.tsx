import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ActiveHandleProvider } from '../hooks/useActiveHandle';
import { WorkspacePage } from '../features/workspace/WorkspacePage';
import { ApiExecutionRun } from '../types';

function createExecWorkspaceMock() {
  let storedRuns: ApiExecutionRun[] = [];
  let mode: 'pass' | 'compile_error' | 'whitespace' = 'pass';

  const setMode = (next: 'pass' | 'compile_error' | 'whitespace') => {
    mode = next;
  };

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input.toString();
    const url = new URL(raw, 'http://127.0.0.1:5173');
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.pathname === '/api/execute/runtimes') {
      return new Response(
        JSON.stringify({
          languages: [
            { key: 'cpp17', version_label: 'C++17 (GCC 14.1.0)', primary_provider: 'judge0' },
            { key: 'cpp20', version_label: 'C++20 (GCC 14.1.0)', primary_provider: 'judge0' },
            { key: 'python3', version_label: 'Python (3.13.2)', primary_provider: 'judge0' },
            { key: 'java', version_label: 'Java (JDK 17.0.6)', primary_provider: 'judge0' },
          ],
          providers: [],
          limits: {
            max_source_bytes: 65536,
            max_io_bytes: 65536,
            max_cases_per_run: 8,
            cpu_time_limit_seconds: 5,
            memory_limit_kb: 262144,
          },
          privacy_notice: 'Only source code and test inputs are sent to remote sandboxes.',
          judge_disclaimer: 'Not an official judge verdict.',
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/execute' && method === 'POST') {
      const body = JSON.parse(String(init?.body ?? '{}'));
      const run: ApiExecutionRun =
        mode === 'compile_error'
          ? {
              run_id: 'run_ce1',
              owner_scope: 'local_private',
              problem_id: body.problem_id,
              language: body.language,
              language_version: 'C++20 (GCC 14.1.0)',
              provider: 'judge0',
              fallback_used: false,
              comparison_mode: body.comparison_mode,
              overall_status: 'compile_error',
              passed_count: 0,
              verifiable_count: body.cases.length,
              total_count: body.cases.length,
              is_official_judge: false,
              source_code: body.source_code,
              cases: body.cases.map((c: any, idx: number) => ({
                index: idx,
                label: c.label,
                is_custom: c.is_custom,
                status: 'compile_error',
                stdin: c.input,
                expected_output: c.expected_output,
                actual_output: '',
                stderr: '',
                compile_output: 'main.cpp:4: error: expected ;',
                time_ms: null,
                memory_kb: null,
                whitespace_only_diff: false,
                provider_status: 'Compilation Error',
              })),
              created_at: '2026-12-11T07:00:00+00:00',
            }
          : mode === 'whitespace'
            ? {
                run_id: 'run_ws1',
                owner_scope: 'local_private',
                problem_id: body.problem_id,
                language: body.language,
                language_version: 'Python (3.13.2)',
                provider: 'judge0',
                fallback_used: false,
                comparison_mode: body.comparison_mode,
                overall_status:
                  body.comparison_mode === 'exact' ? 'wrong_output' : 'passed',
                passed_count: body.comparison_mode === 'exact' ? 0 : 1,
                verifiable_count: 1,
                total_count: 1,
                is_official_judge: false,
                source_code: body.source_code,
                cases: [
                  {
                    index: 0,
                    label: body.cases[0].label,
                    is_custom: body.cases[0].is_custom,
                    status: body.comparison_mode === 'exact' ? 'wrong_output' : 'passed',
                    stdin: body.cases[0].input,
                    expected_output: body.cases[0].expected_output,
                    actual_output: 'YES',
                    stderr: '',
                    compile_output: '',
                    time_ms: 21,
                    memory_kb: 4100,
                    whitespace_only_diff: true,
                    provider_status: 'Accepted',
                  },
                ],
                created_at: '2026-12-11T07:05:00+00:00',
              }
            : {
                run_id: `run_ok_${storedRuns.length + 1}`,
                owner_scope: 'local_private',
                problem_id: body.problem_id,
                language: body.language,
                language_version: 'C++20 (GCC 14.1.0)',
                provider: 'judge0',
                fallback_used: false,
                comparison_mode: body.comparison_mode,
                overall_status:
                  body.cases.every((c: any) => !c.expected_output) ? 'completed' : 'passed',
                passed_count: body.cases.filter((c: any) => c.expected_output).length,
                verifiable_count: body.cases.filter((c: any) => c.expected_output).length,
                total_count: body.cases.length,
                is_official_judge: false,
                source_code: body.source_code,
                cases: body.cases.map((c: any, idx: number) => ({
                  index: idx,
                  label: c.label,
                  is_custom: c.is_custom,
                  status: c.expected_output ? 'passed' : 'completed',
                  stdin: c.input,
                  expected_output: c.expected_output,
                  actual_output: c.expected_output ?? '42\n',
                  stderr: '',
                  compile_output: '',
                  time_ms: 14,
                  memory_kb: 3420,
                  whitespace_only_diff: false,
                  provider_status: 'Accepted',
                })),
                created_at: '2026-12-11T07:10:00+00:00',
              };
      storedRuns = [run, ...storedRuns];
      return new Response(JSON.stringify(run), { status: 200 });
    }

    if (url.pathname.startsWith('/api/execute/history/')) {
      const parts = url.pathname.replace('/api/execute/history/', '').split('/');
      if (method === 'GET') {
        return new Response(
          JSON.stringify({ owner_scope: 'local_private', problem_id: parts[0], items: storedRuns }),
          { status: 200 },
        );
      }
      if (method === 'DELETE' && parts.length === 2) {
        storedRuns = storedRuns.filter((r) => r.run_id !== parts[1]);
        return new Response(JSON.stringify({ deleted: true }), { status: 200 });
      }
      if (method === 'DELETE') {
        storedRuns = [];
        return new Response(JSON.stringify({ deleted_count: 1 }), { status: 200 });
      }
    }

    if (url.pathname === '/api/statements/stats') {
      return new Response(JSON.stringify({ cached_count: 1, total_bytes: 512 }), { status: 200 });
    }

    if (url.pathname === '/api/problems/4A/statement') {
      return new Response(
        JSON.stringify({
          problem_id: '4A',
          title: 'A. Watermelon',
          time_limit: '1 second',
          memory_limit: '64 megabytes',
          input_format_label: 'standard input',
          output_format_label: 'standard output',
          statement_html: '<p>Watermelon weight check.</p>',
          input_spec_html: null,
          output_spec_html: null,
          notes_html: null,
          samples: [
            { input: '8\n', output: 'YES\n' },
            { input: '2\n', output: 'NO\n' },
          ],
          source_url: 'https://codeforces.com/problemset/problem/4/A',
          import_source: 'extension',
          size_bytes: 512,
          imported_at: '2026-12-11T06:00:00+00:00',
        }),
        { status: 200 },
      );
    }

    if (url.pathname === '/api/problems/4A') {
      return new Response(
        JSON.stringify({
          problem_id: '4A',
          contest_id: 4,
          problem_index: 'A',
          name: 'Watermelon',
          problem_type: 'PROGRAMMING',
          points: null,
          rating: 800,
          solved_count: 759059,
          tags: ['brute force', 'math'],
          contest_name: 'Codeforces Beta Round 4',
          contest_start_time: 1270000000,
          user_status: null,
          user_attempts: null,
          updated_at: '2026-12-10T08:21:48+00:00',
          contest: null,
        }),
        { status: 200 },
      );
    }

    return new Response(JSON.stringify({ detail: 'Not found' }), { status: 404 });
  });

  return { fetchMock: fetchMock as unknown as typeof fetch, setMode };
}

describe('Phase 7 Remote Code Execution & Run History UI', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('executes samples, custom inputs without expected output, compile diagnostics, and manages run history', async () => {
    const { fetchMock, setMode } = createExecWorkspaceMock();
    globalThis.fetch = fetchMock;

    render(
      <MemoryRouter initialEntries={['/workspace/4A']}>
        <ActiveHandleProvider>
          <Routes>
            <Route path="/workspace/:problemId" element={<WorkspacePage theme="dark" />} />
          </Routes>
        </ActiveHandleProvider>
      </MemoryRouter>,
    );

    expect(await screen.findByTestId('integrated-statement')).toBeInTheDocument();
    const runBtn = screen.getByRole('button', { name: /^Run$/i });
    expect(runBtn).toBeEnabled();
    expect(screen.getByRole('button', { name: /Submit \(Phase 9\)/i })).toBeDisabled();

    // 1. Run all sample cases
    fireEvent.click(runBtn);
    const resultPanel = await screen.findByTestId('execution-result-panel');
    expect(resultPanel).toHaveTextContent('Sample Passed (2/2)');
    expect(resultPanel).toHaveTextContent('Judge0 CE · C++20 (GCC 14.1.0)');
    expect(resultPanel).toHaveTextContent('14 ms');
    expect(resultPanel).toHaveTextContent('3,420 KB');

    // 2. Run custom input WITHOUT expected output -> must show Execution Completed, not Sample Passed
    fireEvent.click(screen.getByRole('tab', { name: /Custom/i }));
    fireEvent.change(screen.getByLabelText('Custom test input'), {
      target: { value: '12\n' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Run Custom$/i }));
    await waitFor(() => {
      expect(screen.getByTestId('execution-result-panel')).toHaveTextContent('Execution Completed');
    });

    // 3. Compilation error diagnostics
    setMode('compile_error');
    fireEvent.click(screen.getByRole('button', { name: /^Run$/i }));
    await waitFor(() => {
      const panel = screen.getByTestId('execution-result-panel');
      expect(panel).toHaveTextContent('Compilation Error');
      expect(panel).toHaveTextContent('main.cpp:4: error: expected ;');
    });

    // 4. Exact vs Normalized comparison mode
    setMode('whitespace');
    fireEvent.click(screen.getByRole('button', { name: /Compare: Normalized/i }));
    expect(screen.getByRole('button', { name: /Compare: Exact/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Case 1/i }));
    fireEvent.click(screen.getByRole('button', { name: /Run Case 1/i }));
    await waitFor(() => {
      const panel = screen.getByTestId('execution-result-panel');
      expect(panel).toHaveTextContent('Sample Output Mismatch (0/1)');
      expect(panel).toHaveTextContent('Whitespace differs');
    });

    // 5. Run History tab: inspect, restore snapshot, delete, clear
    fireEvent.click(screen.getByRole('tab', { name: /Runs \(4\)/i }));
    const histPanel = await screen.findByTestId('run-history-panel');
    expect(histPanel).toHaveTextContent('Local sandbox runs are stored separately');
    fireEvent.click(screen.getByLabelText('Delete run run_ce1'));
    await waitFor(() => expect(screen.queryByLabelText('Delete run run_ce1')).not.toBeInTheDocument());

    fireEvent.click(screen.getByLabelText('Clear all run history'));
    expect(await screen.findByText(/No local sandbox runs yet/i)).toBeInTheDocument();
  });
});
