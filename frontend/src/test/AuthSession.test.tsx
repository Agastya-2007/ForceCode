import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '../App';

describe('Phase 8 OIDC Authentication & Local Migration UI', () => {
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

  it('renders unauthenticated Sign in with Codeforces and keeps public lookup clearly unverified', async () => {
    globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://127.0.0.1:5173');
      if (parsed.pathname === '/api/auth/session') {
        return new Response(
          JSON.stringify({
            authenticated: false,
            auth_mode: 'anonymous_local',
            oidc_configured: true,
            account: null,
            csrf_token: null,
            local_migration_summary: null,
            permissions: {
              can_read_public_stats: true,
              identity_verified: false,
              can_submit_official: false,
              submission_note: 'Official submissions disabled until Phase 9.',
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppShell />
      </MemoryRouter>,
    );

    const loginLinks = await screen.findAllByRole('link', { name: /Sign in with Codeforces/i });
    expect(loginLinks.length).toBeGreaterThanOrEqual(1);
    expect(await screen.findByText(/Unverified Lookup/i)).toBeInTheDocument();
  });

  it('displays verified avatar, handle, rating, rank, handles explicit migration with CSRF, isolates drafts, and supports logout', async () => {
    let loggedOut = false;
    let migrated = false;
    let lastMigrateHeaders: HeadersInit | undefined;
    let lastLogoutHeaders: HeadersInit | undefined;

    // Seed anonymous local draft before verified sign-in
    window.localStorage.setItem('fc_draft_1850E_cpp20', '// anonymous local draft');

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      const parsed = new URL(url, 'http://127.0.0.1:5173');

      if (parsed.pathname === '/api/auth/session') {
        if (loggedOut) {
          return new Response(
            JSON.stringify({
              authenticated: false,
              auth_mode: 'anonymous_local',
              oidc_configured: true,
              account: null,
              csrf_token: null,
              local_migration_summary: null,
              permissions: {
                can_read_public_stats: true,
                identity_verified: false,
                can_submit_official: false,
                submission_note: 'Official submissions disabled until Phase 9.',
              },
            }),
            { status: 200 },
          );
        }
        return new Response(
          JSON.stringify({
            authenticated: true,
            auth_mode: 'oidc_verified',
            oidc_configured: true,
            account: {
              owner_id: 'cf:98765',
              cf_sub: '98765',
              handle: 'Agastya_Agarwal',
              avatar: 'https://userpic.codeforces.org/98765/avatar.jpg',
              rating: 1245,
              rank: 'pupil',
              last_login_at: '2026-12-12T12:00:00+00:00',
            },
            csrf_token: 'csrf_tok_phase8',
            local_migration_summary: migrated
              ? null
              : {
                  notes_count: 1,
                  bookmarks_count: 2,
                  lists_count: 0,
                  revisions_count: 1,
                  run_history_count: 0,
                  total_items: 4,
                },
            permissions: {
              can_read_public_stats: true,
              identity_verified: true,
              can_submit_official: false,
              submission_note: 'Official submissions remain disabled until Phase 9.',
            },
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/auth/migrate' && init?.method === 'POST') {
        lastMigrateHeaders = init.headers;
        migrated = true;
        return new Response(
          JSON.stringify({
            status: 'migrated',
            target_owner_id: 'cf:98765',
            moved: { notes: 1, bookmarks: 2, lists: 0, revisions: 1, run_history: 0 },
            skipped_conflicts: { notes: 0, bookmarks: 0, revisions: 0 },
          }),
          { status: 200 },
        );
      }

      if (parsed.pathname === '/api/auth/logout' && init?.method === 'POST') {
        lastLogoutHeaders = init.headers;
        loggedOut = true;
        return new Response(JSON.stringify({ logged_out: true, handle: 'Agastya_Agarwal' }), {
          status: 200,
        });
      }

      return new Response(JSON.stringify({ items: [] }), { status: 200 });
    }) as unknown as typeof fetch;

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AppShell />
      </MemoryRouter>,
    );

    // Verified OIDC card + migration modal should appear
    expect(await screen.findByText(/Verified OIDC Account/i)).toBeInTheDocument();
    expect(screen.getByText(/Migrate Local Workspace Data\?/i)).toBeInTheDocument();
    expect(screen.getByAltText(/Agastya_Agarwal verified avatar/i)).toBeInTheDocument();
    expect(screen.getByText(/Rating: 1245/i)).toBeInTheDocument();
    expect(screen.getByText(/Official solution submissions remain disabled until Phase 9/i)).toBeInTheDocument();

    // Confirm conflict-safe migration
    fireEvent.click(screen.getByRole('button', { name: /Migrate to @Agastya_Agarwal/i }));

    await waitFor(() => {
      expect(migrated).toBe(true);
    });
    expect((lastMigrateHeaders as Record<string, string>)['X-CSRF-Token']).toBe('csrf_tok_phase8');
    // Verify browser draft migrated from anonymous key to verified owner namespace
    expect(window.localStorage.getItem('fc_draft_cf:98765_1850E_cpp20')).toBe(
      '// anonymous local draft',
    );
    expect(window.localStorage.getItem('fc_draft_1850E_cpp20')).toBeNull();

    // Sign out with CSRF protection
    const signOutButtons = screen.getAllByRole('button', { name: /Sign out/i });
    fireEvent.click(signOutButtons[0]);

    await waitFor(() => {
      expect(loggedOut).toBe(true);
    });
    expect((lastLogoutHeaders as Record<string, string>)['X-CSRF-Token']).toBe('csrf_tok_phase8');
    expect(await screen.findByText(/Signed out of your ForceCode verified session/i)).toBeInTheDocument();
  });

  it('displays clear error alert when Codeforces sign-in is cancelled', async () => {
    globalThis.fetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          authenticated: false,
          auth_mode: 'anonymous_local',
          oidc_configured: true,
          account: null,
          csrf_token: null,
          local_migration_summary: null,
          permissions: {
            can_read_public_stats: true,
            identity_verified: false,
            can_submit_official: false,
            submission_note: '',
          },
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    window.history.replaceState({}, '', '/dashboard?auth_error=oauth_cancelled');

    render(
      <MemoryRouter initialEntries={['/dashboard?auth_error=oauth_cancelled']}>
        <AppShell />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/Codeforces sign-in was cancelled/i),
    ).toBeInTheDocument();
  });
});
