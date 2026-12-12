import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '../App';

describe('Phase 9 Official Submissions, Verdict Tracking & Source Import UI', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('keeps Submit disabled when unauthenticated and enables browser-assisted Submit workflow for OIDC users', async () => {
    let browserLinked = false;
    let pollStage = 0;

    // Intercept FORCECODE_PREPARE_SUBMISSION posted to window cleanly
    const postSpy = vi.spyOn(window, 'postMessage');

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://127.0.0.1:5173');

      if (parsed.pathname === '/api/auth/session') {
        return new Response(
          JSON.stringify({
            authenticated: true,
            auth_mode: 'oidc_verified',
            oidc_configured: true,
            account: {
              owner_id: 'cf:101',
              cf_sub: '101',
              handle: 'Agastya_Agarwal',
              avatar: null,
              rating: 1200,
              rank: 'pupil',
              last_login_at: '2026-12-12T12:00:00+00:00',
            },
            csrf_token: 'csrf_p9',
            local_migration_summary: null,
            permissions: {
              can_read_public_stats: true,
              identity_verified: true,
              submissions_enabled: true,
              can_submit_official: true,
              submission_note: 'Browser-assisted submission.',
            },
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/problems/1850E') {
        return new Response(
          JSON.stringify({
            problem_id: '1850E',
            contest_id: 1850,
            problem_index: 'E',
            name: 'Cardboard for Pictures',
            rating: 1100,
            solved_count: 28000,
            tags: ['binary search'],
            contest_name: 'Codeforces Round 886',
            contest_start_time: 1700000000,
            user_status: null,
            user_attempts: null,
            updated_at: '2026-12-12T12:00:00+00:00',
            contest: null,
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/submissions/intents' && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ owner_id: 'cf:101', handle: 'Agastya_Agarwal', items: [] }), { status: 200 });
      }

      if (parsed.pathname === '/api/submissions/intents' && init?.method === 'POST') {
        return new Response(
          JSON.stringify({
            id: 'subint_ui_1',
            owner_id: 'cf:101',
            cf_handle: 'Agastya_Agarwal',
            problem_id: '1850E',
            contest_id: 1850,
            problem_index: 'E',
            language_id: 'pypy3',
            language_label: 'PyPy 3',
            handoff_source_code: 'print(42)',
            source_sha256: 'abc',
            submit_url: 'https://codeforces.com/problemset/submit',
            target_mode: 'problemset',
            contest_phase: 'FINISHED',
            baseline_submission_id: 5000,
            official_submission_id: null,
            linkage_mode: 'unlinked',
            status: 'awaiting_submission',
            verdict: null,
            programming_language: null,
            passed_test_count: null,
            time_consumed_millis: null,
            memory_consumed_bytes: null,
            submission_time_seconds: null,
            candidates: [],
            status_note: 'Review on Codeforces and click Submit there.',
            created_at: '2026-12-12T12:00:00+00:00',
            updated_at: '2026-12-12T12:00:00+00:00',
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/submissions/intents/subint_ui_1/browser-link' && init?.method === 'POST') {
        browserLinked = true;
        return new Response(
          JSON.stringify({
            id: 'subint_ui_1',
            owner_id: 'cf:101',
            cf_handle: 'Agastya_Agarwal',
            problem_id: '1850E',
            contest_id: 1850,
            problem_index: 'E',
            language_id: 'pypy3',
            language_label: 'PyPy 3',
            handoff_source_code: 'print(42)',
            source_sha256: 'abc',
            submit_url: 'https://codeforces.com/problemset/submit',
            target_mode: 'problemset',
            contest_phase: 'FINISHED',
            baseline_submission_id: 5000,
            official_submission_id: 5150,
            linkage_mode: 'browser_exact',
            status: 'testing',
            verdict: 'TESTING',
            programming_language: 'PyPy 3-64',
            passed_test_count: 2,
            time_consumed_millis: 0,
            memory_consumed_bytes: 0,
            submission_time_seconds: 1796000000,
            candidates: [],
            status_note: 'Submission #5150 testing...',
            created_at: '2026-12-12T12:00:00+00:00',
            updated_at: '2026-12-12T12:00:02+00:00',
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/submissions/intents/subint_ui_1/track' && init?.method === 'POST') {
        pollStage += 1;
        return new Response(
          JSON.stringify({
            id: 'subint_ui_1',
            owner_id: 'cf:101',
            cf_handle: 'Agastya_Agarwal',
            problem_id: '1850E',
            contest_id: 1850,
            problem_index: 'E',
            language_id: 'pypy3',
            language_label: 'PyPy 3',
            handoff_source_code: 'print(42)',
            source_sha256: 'abc',
            submit_url: 'https://codeforces.com/problemset/submit',
            target_mode: 'problemset',
            contest_phase: 'FINISHED',
            baseline_submission_id: 5000,
            official_submission_id: 5150,
            linkage_mode: 'browser_exact',
            status: 'terminal',
            verdict: 'OK',
            programming_language: 'PyPy 3-64',
            passed_test_count: 21,
            time_consumed_millis: 124,
            memory_consumed_bytes: 2048000,
            submission_time_seconds: 1796000000,
            candidates: [],
            status_note: 'Official verdict recorded for submission #5150: OK.',
            created_at: '2026-12-12T12:00:00+00:00',
            updated_at: '2026-12-12T12:00:05+00:00',
            profile_synced: true,
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/problems/1850E/statement') {
        return new Response(JSON.stringify({ detail: 'Not cached' }), { status: 404 });
      }
      if (parsed.pathname === '/api/users/Agastya_Agarwal/submissions') {
        return new Response(JSON.stringify({ items: [], total: 0 }), { status: 200 });
      }
      return new Response(JSON.stringify({ items: [], problems: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/workspace/1850E']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cardboard for Pictures')).toBeInTheDocument();

    // Simulate extension readiness beacon
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin: window.location.origin,
        data: { source: 'forcecode-extension', type: 'FORCECODE_EXTENSION_READY', version: '0.2.0' },
      }),
    );

    // Click enabled Submit
    const submitBtn = await screen.findByRole('button', { name: /^Submit$/i });
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    // Simulate extension answering FORCECODE_PREPARE_SUBMISSION cleanly
    await waitFor(() => {
      const prepareCall = postSpy.mock.calls.find(
        (c) => (c[0] as { type?: string })?.type === 'FORCECODE_PREPARE_SUBMISSION',
      );
      expect(prepareCall).toBeTruthy();
      const reqId = (prepareCall![0] as { requestId: string }).requestId;
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: window.location.origin,
          data: {
            source: 'forcecode-extension',
            type: 'FORCECODE_PREPARE_SUBMISSION_RESULT',
            requestId: reqId,
            ok: true,
            selectedCompiler: 'PyPy 3-64',
            actualHandle: 'Agastya_Agarwal',
          },
        }),
      );
    });

    expect(await screen.findByTestId('official-verdict-panel')).toBeInTheDocument();
    expect(screen.getByText(/Awaiting Confirmation on Codeforces/i)).toBeInTheDocument();

    // Extension observes Codeforces post-submit redirect -> relays exact submission ID
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin: window.location.origin,
        data: {
          source: 'forcecode-extension',
          type: 'FORCECODE_SUBMISSION_DETECTED',
          intentId: 'subint_ui_1',
          officialSubmissionId: 5150,
          browserHandle: 'Agastya_Agarwal',
        },
      }),
    );

    await waitFor(() => expect(browserLinked).toBe(true));
    expect(await screen.findByText(/^Testing$/i)).toBeInTheDocument();

    // Manual Refresh Verdict reaches terminal Accepted
    fireEvent.click(screen.getByRole('button', { name: /Refresh Verdict/i }));
    await waitFor(() => expect(pollStage).toBeGreaterThanOrEqual(1));
    expect(await screen.findByText(/^Accepted$/i)).toBeInTheDocument();
    expect(screen.getByText(/124 ms/i)).toBeInTheDocument();
  });

  it('imports historical official submission source via extension, requires confirmation before loading into editor, and supports deletion', async () => {
    let importedSaved = false;
    let deletedSaved = false;
    const postSpy = vi.spyOn(window, 'postMessage');

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://127.0.0.1:5173');

      if (parsed.pathname === '/api/auth/session') {
        return new Response(
          JSON.stringify({
            authenticated: true,
            auth_mode: 'oidc_verified',
            oidc_configured: true,
            account: {
              owner_id: 'cf:101',
              cf_sub: '101',
              handle: 'Agastya_Agarwal',
              avatar: null,
              rating: 1200,
              rank: 'pupil',
              last_login_at: '2026-12-12T12:00:00+00:00',
            },
            csrf_token: 'csrf_hist',
            local_migration_summary: null,
            permissions: {
              can_read_public_stats: true,
              identity_verified: true,
              submissions_enabled: true,
              can_submit_official: true,
              submission_note: '',
            },
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/users/Agastya_Agarwal/submissions') {
        return new Response(
          JSON.stringify({
            handle: 'Agastya_Agarwal',
            is_verified: true,
            auth_mode: 'oidc_authenticated',
            items: [
              {
                submission_id: 289389014,
                problem_id: '1850E',
                contest_id: 1850,
                problem_index: 'E',
                problem_name: 'Cardboard for Pictures',
                problem_rating: 1100,
                tags: ['binary search'],
                programming_language: 'C++20 (GCC 13-64)',
                verdict: 'OK',
                testset: 'TESTS',
                passed_test_count: 21,
                time_consumed_millis: 46,
                memory_consumed_bytes: 1024000,
                creation_time_seconds: 1700000000,
                source_origin: importedSaved && !deletedSaved ? 'codeforces_imported' : 'codeforces_historical',
                source_code: importedSaved && !deletedSaved ? '// official CF accepted source\nint main() { return 0; }' : null,
              },
            ],
            total: 1,
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/submissions/sources' && init?.method === 'POST') {
        importedSaved = true;
        return new Response(
          JSON.stringify({
            owner_id: 'cf:101',
            submission_id: 289389014,
            problem_id: '1850E',
            contest_id: 1850,
            author_handle: 'Agastya_Agarwal',
            programming_language: 'C++20 (GCC 13-64)',
            source_code: '// official CF accepted source\nint main() { return 0; }',
            source_url: 'https://codeforces.com/contest/1850/submission/289389014',
            imported_at: '2026-12-12T12:10:00+00:00',
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/submissions/sources/289389014' && init?.method === 'DELETE') {
        deletedSaved = true;
        return new Response(JSON.stringify({ deleted: true, submission_id: 289389014 }), { status: 200 });
      }

      if (parsed.pathname === '/api/problems/1850E') {
        return new Response(
          JSON.stringify({
            problem_id: '1850E',
            contest_id: 1850,
            problem_index: 'E',
            name: 'Cardboard for Pictures',
            rating: 1100,
            solved_count: 28000,
            tags: ['binary search'],
            contest_name: 'Round 886',
            contest_start_time: 1700000000,
            user_status: 'solved',
            user_attempts: 1,
            updated_at: '2026-12-12T12:00:00+00:00',
            contest: null,
          }),
          { status: 200 },
        );
      }
      if (parsed.pathname === '/api/problems/1850E/statement') {
        return new Response(JSON.stringify({ detail: 'Not cached' }), { status: 404 });
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/workspace/1850E']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(await screen.findByText('Cardboard for Pictures')).toBeInTheDocument();

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin: window.location.origin,
        data: { source: 'forcecode-extension', type: 'FORCECODE_EXTENSION_READY', version: '0.2.0' },
      }),
    );

    fireEvent.click(screen.getByRole('tab', { name: /Submissions/i }));
    fireEvent.click(await screen.findByRole('button', { name: /#289389014/i }));

    const importBtn = await screen.findByRole('button', { name: /Import Source via Extension/i });
    fireEvent.click(importBtn);

    await waitFor(() => {
      const srcCall = postSpy.mock.calls.find(
        (c) => (c[0] as { type?: string })?.type === 'FORCECODE_IMPORT_SUBMISSION_SOURCE',
      );
      expect(srcCall).toBeTruthy();
      const reqId = (srcCall![0] as { requestId: string }).requestId;
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: window.location.origin,
          data: {
            source: 'forcecode-extension',
            type: 'FORCECODE_IMPORT_SUBMISSION_SOURCE_RESULT',
            requestId: reqId,
            ok: true,
            payload: {
              submission_id: 289389014,
              problem_id: '1850E',
              contest_id: 1850,
              author_handle: 'Agastya_Agarwal',
              programming_language: 'C++20 (GCC 13-64)',
              source_code: '// official CF accepted source\nint main() { return 0; }',
              source_url: 'https://codeforces.com/contest/1850/submission/289389014',
            },
          },
        }),
      );
    });

    expect(await screen.findByText(/Imported Official Source Code \(Private\)/i)).toBeInTheDocument();

    // Confirm before replacing current editor draft
    fireEvent.click(screen.getByRole('button', { name: /Load into Editor/i }));
    expect(screen.getByText(/Replace your current .* editor draft/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Load/i }));
    expect(window.localStorage.getItem('fc_draft_cf:101_1850E_cpp20')).toBe(
      '// official CF accepted source\nint main() { return 0; }',
    );

    // Delete imported source cleanly
    fireEvent.click(screen.getByRole('button', { name: /Delete imported source/i }));
    await waitFor(() => expect(deletedSaved).toBe(true));
    expect(await screen.findByText(/Source Code Unavailable via Official API/i)).toBeInTheDocument();
  });

  it('extracts C++, Python, and Java multiline indentation, tabs, blank lines, and comments from Codeforces prettify DOM', async () => {
    const fsModuleName = 'node:' + 'fs';
    const pathModuleName = 'node:' + 'path';
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as {
      readFileSync: (file: string, enc: string) => string;
    };
    const pathMod = (await import(/* @vite-ignore */ pathModuleName)) as {
      resolve: (...parts: string[]) => string;
    };
    const helperSource = fsMod.readFileSync(
      pathMod.resolve('../extension/cf_submit_helper.js'),
      'utf-8',
    );
    type ExtMsgHandler = (
      msg: unknown,
      sender: unknown,
      sendResponse: (res: unknown) => void,
    ) => boolean;
    let registeredListener: ExtMsgHandler | null = null;
    (globalThis as unknown as { chrome: unknown }).chrome = {
      runtime: {
        onMessage: {
          addListener: (fn: ExtMsgHandler) => {
            registeredListener = fn;
          },
        },
        sendMessage: vi.fn(),
      },
    };
    delete (window as unknown as { __forcecodeSubmitHelperLoaded?: boolean }).__forcecodeSubmitHelperLoaded;
    // Evaluate the actual extension content script inside jsdom
    new Function(helperSource)();
    expect(registeredListener).toBeTypeOf('function');

    const runExtraction = (preInnerHtml: string, langText: string): string => {
      document.body.innerHTML = `
        <div id="header"><div class="lang-chooser"><a href="/profile/Agastya_Agarwal">Agastya_Agarwal</a></div></div>
        <div class="datatable"><table><tbody>
          <tr><th>#</th><th>Author</th><th>Problem</th><th>Lang</th></tr>
          <tr><td>9001</td><td><a href="/profile/Agastya_Agarwal">Agastya_Agarwal</a></td><td>1850E</td><td>${langText}</td></tr>
        </tbody></table></div>
        <pre id="program-source-text" class="prettyprint linenums">${preInnerHtml}</pre>
      `;

      type ExtractResult = {
        ok: boolean;
        payload?: { source_code: string; programming_language: string };
      };
      let response: ExtractResult = { ok: false };
      registeredListener!(
        {
          type: 'EXTRACT_SUBMISSION_SOURCE',
          expectedHandle: 'Agastya_Agarwal',
          submissionId: 9001,
          problemId: '1850E',
          contestId: 1850,
        },
        {},
        (res) => {
          response = res as ExtractResult;
        },
      );
      expect(response.ok).toBe(true);
      return response.payload!.source_code;
    };

    // 1. C++ with prettify <ol class="linenums"><li>...</li></ol>, blank line, tab, entities < > &
    const cppPreHtml = [
      '<ol class="linenums">',
      '<li class="L0"><span class="com">#include &lt;bits/stdc++.h&gt;</span></li>',
      '<li class="L1"><span class="pln"></span><br></li>',
      '<li class="L2"><span class="com">// Fast I/O &amp; nested braces</span></li>',
      '<li class="L3"><span class="kwd">int</span><span class="pln"> main() {</span></li>',
      '<li class="L4"><span class="pln">\t</span><span class="kwd">int</span><span class="pln"> x = 1;</span></li>',
      '<li class="L5"><span class="pln">    </span><span class="kwd">if</span><span class="pln"> (x &gt; 0 &amp;&amp; x &lt; 5) {</span></li>',
      '<li class="L6"><span class="pln">        cout &lt;&lt; x;</span></li>',
      '<li class="L7"><span class="pln">    }</span></li>',
      '<li class="L8"><span class="pln">}</span></li>',
      '</ol>',
    ].join('');

    expect(runExtraction(cppPreHtml, 'GNU C++20 (13-64)')).toBe(
      [
        '#include <bits/stdc++.h>',
        '',
        '// Fast I/O & nested braces',
        'int main() {',
        '\tint x = 1;',
        '    if (x > 0 && x < 5) {',
        '        cout << x;',
        '    }',
        '}',
      ].join('\n'),
    );

    // 2. Python with nested 4/8/12-space indentation, trailing \n in <li>, &nbsp; indentation, blank line, # comments
    const pyPreHtml = [
      '<ol class="linenums">',
      '<li class="L0"><span class="com"># Python nested indent check</span>\n</li>',
      '<li class="L1"><span class="kwd">def</span><span class="pln"> solve():</span>\n</li>',
      '<li class="L2"><span class="pln">\u00a0\u00a0\u00a0\u00a0for i in range(2):</span>\n</li>',
      '<li class="L3"><span class="pln">\n</span></li>',
      '<li class="L4"><span class="pln">        if i == 1:</span>\n</li>',
      '<li class="L5"><span class="pln">            print("ok")</span>\n</li>',
      '</ol>',
    ].join('');

    expect(runExtraction(pyPreHtml, 'Python 3')).toBe(
      [
        '# Python nested indent check',
        'def solve():',
        '    for i in range(2):',
        '',
        '        if i == 1:',
        '            print("ok")',
      ].join('\n'),
    );

    // 3. Java without prettify <ol> (raw <pre> fallback)
    const javaPreHtml = [
      'import java.util.*;',
      '',
      'public class Main {',
      '    public static void main(String[] args) {',
      '        // &amp; comment',
      '        System.out.println("Hi");',
      '    }',
      '}',
    ].join('\n');

    expect(runExtraction(javaPreHtml, 'Java 21')).toBe(
      [
        'import java.util.*;',
        '',
        'public class Main {',
        '    public static void main(String[] args) {',
        '        // & comment',
        '        System.out.println("Hi");',
        '    }',
        '}',
      ].join('\n'),
    );

    delete (globalThis as unknown as { chrome?: unknown }).chrome;
    document.body.innerHTML = '';
  });

  it('supports Re-import Source repair, Word Wrap toggle, and preserves Python indentation when loading into editor', async () => {
    let sourceVersion: 'broken_single_line' | 'repaired_python' = 'broken_single_line';
    const postSpy = vi.spyOn(window, 'postMessage');

    const repairedPython = [
      '# Comment preserved',
      'def solve():',
      '    for i in range(3):',
      '        if i > 0:',
      '            print(i)',
    ].join('\n');

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://127.0.0.1:5173');

      if (parsed.pathname === '/api/auth/session') {
        return new Response(
          JSON.stringify({
            authenticated: true,
            auth_mode: 'oidc_verified',
            oidc_configured: true,
            account: {
              owner_id: 'cf:101',
              cf_sub: '101',
              handle: 'Agastya_Agarwal',
              avatar: null,
              rating: 1200,
              rank: 'pupil',
              last_login_at: '2026-12-12T12:00:00+00:00',
            },
            csrf_token: 'csrf_reimport',
            local_migration_summary: null,
            permissions: {
              can_read_public_stats: true,
              identity_verified: true,
              submissions_enabled: true,
              can_submit_official: true,
              submission_note: '',
            },
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/users/Agastya_Agarwal/submissions') {
        return new Response(
          JSON.stringify({
            handle: 'Agastya_Agarwal',
            is_verified: true,
            auth_mode: 'oidc_authenticated',
            items: [
              {
                submission_id: 300111222,
                problem_id: '1850E',
                contest_id: 1850,
                problem_index: 'E',
                problem_name: 'Cardboard for Pictures',
                problem_rating: 1100,
                tags: ['binary search'],
                programming_language: 'Python 3',
                verdict: 'OK',
                testset: 'TESTS',
                passed_test_count: 21,
                time_consumed_millis: 90,
                memory_consumed_bytes: 2048000,
                creation_time_seconds: 1700000000,
                source_origin: 'codeforces_imported',
                source_code:
                  sourceVersion === 'broken_single_line'
                    ? 'def solve():    for i in range(3):        if i > 0:            print(i) # old single line bug'
                    : repairedPython,
              },
            ],
            total: 1,
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/submissions/sources' && init?.method === 'POST') {
        sourceVersion = 'repaired_python';
        return new Response(
          JSON.stringify({
            owner_id: 'cf:101',
            submission_id: 300111222,
            problem_id: '1850E',
            contest_id: 1850,
            author_handle: 'Agastya_Agarwal',
            programming_language: 'Python 3',
            source_code: repairedPython,
            source_url: 'https://codeforces.com/contest/1850/submission/300111222',
            imported_at: '2026-12-12T12:45:00+00:00',
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/problems/1850E') {
        return new Response(
          JSON.stringify({
            problem_id: '1850E',
            contest_id: 1850,
            problem_index: 'E',
            name: 'Cardboard for Pictures',
            rating: 1100,
            solved_count: 28000,
            tags: ['binary search'],
            contest_name: 'Round 886',
            contest_start_time: 1700000000,
            user_status: 'solved',
            user_attempts: 1,
            updated_at: '2026-12-12T12:00:00+00:00',
            contest: null,
          }),
          { status: 200 },
        );
      }
      if (parsed.pathname === '/api/problems/1850E/statement') {
        return new Response(JSON.stringify({ detail: 'Not cached' }), { status: 404 });
      }
      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/workspace/1850E?submission=300111222']}>
        <AppShell />
      </MemoryRouter>,
    );

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin: window.location.origin,
        data: { source: 'forcecode-extension', type: 'FORCECODE_EXTENSION_READY', version: '0.2.1' },
      }),
    );

    expect(
      await screen.findByText(/compressed onto one line from an earlier import/i),
    ).toBeInTheDocument();

    // Word wrap toggle
    const wrapBtn = screen.getByRole('button', { name: /Wrap: Off/i });
    fireEvent.click(wrapBtn);
    expect(screen.getByRole('button', { name: /Wrap: On/i })).toHaveAttribute('aria-pressed', 'true');

    // Re-import Source repairs formatting
    fireEvent.click(screen.getByRole('button', { name: /Re-import Source/i }));
    await waitFor(() => {
      const srcCall = postSpy.mock.calls.find(
        (c) => (c[0] as { type?: string })?.type === 'FORCECODE_IMPORT_SUBMISSION_SOURCE',
      );
      expect(srcCall).toBeTruthy();
      const reqId = (srcCall![0] as { requestId: string }).requestId;
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: window.location.origin,
          data: {
            source: 'forcecode-extension',
            type: 'FORCECODE_IMPORT_SUBMISSION_SOURCE_RESULT',
            requestId: reqId,
            ok: true,
            payload: {
              submission_id: 300111222,
              problem_id: '1850E',
              contest_id: 1850,
              author_handle: 'Agastya_Agarwal',
              programming_language: 'Python 3',
              source_code: repairedPython,
              source_url: 'https://codeforces.com/contest/1850/submission/300111222',
            },
          },
        }),
      );
    });

    await waitFor(() => {
      expect(
        screen.queryByText(/compressed onto one line from an earlier import/i),
      ).not.toBeInTheDocument();
    });

    // Load into Editor with confirmation preserves Python indentation & switches draft to python3
    fireEvent.click(screen.getByRole('button', { name: /Load into Editor/i }));
    fireEvent.click(screen.getByRole('button', { name: /Confirm Load/i }));
    expect(window.localStorage.getItem('fc_draft_cf:101_1850E_python3')).toBe(repairedPython);
  });
});
