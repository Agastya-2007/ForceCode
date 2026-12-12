import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import {
  getAuthSession,
  logoutAuth,
  migrateLocalData,
  setAuthCsrfToken,
} from '../api/client';
import { ApiAuthSession, ApiMigrationResult } from '../types';
import {
  ANONYMOUS_OWNER_ID,
  countUnmigratedLocalDrafts,
  migrateLocalBrowserDrafts,
} from '../utils/draftStorage';

export interface AuthNotice {
  type: 'success' | 'error';
  message: string;
}

export interface ExtendedMigrationResult {
  backend: ApiMigrationResult | null;
  draftsMigrated: number;
  draftConflictsSkipped: number;
}

interface AuthContextValue {
  session: ApiAuthSession | null;
  loading: boolean;
  authenticated: boolean;
  oidcConfigured: boolean;
  ownerKey: string;
  justVerifiedAuth: boolean;
  authNotice: AuthNotice | null;
  dismissAuthNotice: () => void;
  migrationModalOpen: boolean;
  localDraftsCount: number;
  hasPendingMigration: boolean;
  openMigrationModal: () => void;
  closeMigrationModal: () => void;
  confirmMigration: () => Promise<ExtendedMigrationResult>;
  dismissMigrationPrompt: () => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
  beginLogin: (nextPath?: string) => void;
}

const DEFAULT_UNAUTH_SESSION: ApiAuthSession = {
  authenticated: false,
  auth_mode: 'anonymous_local',
  oidc_configured: false,
  account: null,
  csrf_token: null,
  local_migration_summary: null,
  permissions: {
    can_read_public_stats: true,
    identity_verified: false,
    can_submit_official: false,
    submission_note:
      'Codeforces OIDC verifies account identity (scope: openid) and creates a local ForceCode session. Official solution submissions arrive in Phase 9 via user-confirmed Companion Extension handoff.',
  },
};

function formatAuthError(code: string | null, reason: string | null): string {
  if (code === 'oauth_cancelled' || code === 'login_cancelled') {
    return 'Codeforces sign-in was cancelled. Your public lookup and local workspace remain untouched.';
  }
  if (code === 'oidc_not_configured') {
    return 'Official Codeforces OIDC credentials are not configured in backend/.env.';
  }
  if (reason) return reason;
  return 'Codeforces sign-in could not be completed. Please try again.';
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<ApiAuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [justVerifiedAuth, setJustVerifiedAuth] = useState(false);
  const [authNotice, setAuthNotice] = useState<AuthNotice | null>(null);
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);
  const [localDraftsCount, setLocalDraftsCount] = useState(0);

  const loadSession = useCallback(async (signal?: AbortSignal) => {
    try {
      const data = await getAuthSession(signal);
      setAuthCsrfToken(data.csrf_token ?? null);
      setSession(data);

      if (data.authenticated && data.account) {
        const draftsCount = countUnmigratedLocalDrafts(data.account.owner_id);
        setLocalDraftsCount(draftsCount);
        const totalPending = (data.local_migration_summary?.total_items ?? 0) + draftsCount;
        const promptDismissed =
          typeof window !== 'undefined' &&
          window.localStorage.getItem(`fc_migration_prompt_dismissed_${data.account.owner_id}`) ===
            '1';
        if (totalPending > 0 && !promptDismissed) {
          setMigrationModalOpen(true);
        }
      } else {
        setLocalDraftsCount(0);
        setMigrationModalOpen(false);
      }
    } catch {
      // Gracefully fall back to anonymous_local if /api/auth/session is unavailable (e.g. offline tests)
      setAuthCsrfToken(null);
      setSession(DEFAULT_UNAUTH_SESSION);
      setLocalDraftsCount(0);
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      const authStatus = url.searchParams.get('auth');
      const authError = url.searchParams.get('auth_error');
      const authReason = url.searchParams.get('reason');
      if (authStatus === 'verified') {
        setJustVerifiedAuth(true);
        setAuthNotice({
          type: 'success',
          message: 'Signed in with Codeforces via official OIDC. Your verified identity session is active.',
        });
        url.searchParams.delete('auth');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      } else if (authError) {
        setAuthNotice({
          type: 'error',
          message: formatAuthError(authError, authReason),
        });
        url.searchParams.delete('auth_error');
        url.searchParams.delete('reason');
        window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
      }
    }

    const controller = new AbortController();
    loadSession(controller.signal);
    return () => controller.abort();
  }, [loadSession]);

  const ownerKey =
    session?.authenticated && session.account?.owner_id
      ? session.account.owner_id
      : ANONYMOUS_OWNER_ID;

  const sqlitePending = session?.local_migration_summary?.total_items ?? 0;
  const hasPendingMigration = Boolean(
    session?.authenticated && (sqlitePending > 0 || localDraftsCount > 0),
  );

  const refreshSession = useCallback(async () => {
    await loadSession();
  }, [loadSession]);

  const confirmMigration = useCallback(async (): Promise<ExtendedMigrationResult> => {
    let backendRes: ApiMigrationResult | null = null;
    if (sqlitePending > 0 || session?.local_migration_summary) {
      backendRes = await migrateLocalData('migrate');
    } else if (session?.authenticated) {
      // Ensure backend marks migration_dismissed only if needed; harmless migrate call
      backendRes = await migrateLocalData('migrate');
    }
    const { migratedDrafts, skippedConflicts } = migrateLocalBrowserDrafts(ownerKey);
    if (typeof window !== 'undefined' && session?.account?.owner_id) {
      window.localStorage.setItem(
        `fc_migration_prompt_dismissed_${session.account.owner_id}`,
        '1',
      );
    }
    setMigrationModalOpen(false);
    await loadSession();
    setAuthNotice({
      type: 'success',
      message: `Local workspace data migrated into ${session?.account?.handle ?? 'your verified account'}${
        migratedDrafts > 0 ? ` (${migratedDrafts} code draft${migratedDrafts === 1 ? '' : 's'} moved)` : ''
      }.`,
    });
    return {
      backend: backendRes,
      draftsMigrated: migratedDrafts,
      draftConflictsSkipped: skippedConflicts,
    };
  }, [loadSession, ownerKey, session, sqlitePending]);

  const dismissMigrationPrompt = useCallback(async () => {
    if (session?.authenticated && session.account?.owner_id) {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(
          `fc_migration_prompt_dismissed_${session.account.owner_id}`,
          '1',
        );
      }
      try {
        await migrateLocalData('dismiss');
      } catch {
        // Keep dismissed client-side gracefully if offline
      }
    }
    setMigrationModalOpen(false);
    await loadSession();
  }, [loadSession, session]);

  const logout = useCallback(async () => {
    try {
      await logoutAuth();
    } finally {
      setAuthCsrfToken(null);
      setJustVerifiedAuth(false);
      setMigrationModalOpen(false);
      setAuthNotice({
        type: 'success',
        message: 'Signed out of your ForceCode verified session.',
      });
      await loadSession();
    }
  }, [loadSession]);

  const beginLogin = useCallback((nextPath = '/dashboard') => {
    if (typeof window === 'undefined') return;
    const target = `/api/auth/codeforces/login?next=${encodeURIComponent(nextPath)}`;
    window.location.assign(target);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        session,
        loading,
        authenticated: Boolean(session?.authenticated),
        oidcConfigured: Boolean(session?.oidc_configured),
        ownerKey,
        justVerifiedAuth,
        authNotice,
        dismissAuthNotice: () => setAuthNotice(null),
        migrationModalOpen,
        localDraftsCount,
        hasPendingMigration,
        openMigrationModal: () => setMigrationModalOpen(true),
        closeMigrationModal: () => setMigrationModalOpen(false),
        confirmMigration,
        dismissMigrationPrompt,
        refreshSession,
        logout,
        beginLogin,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

const FALLBACK_AUTH_CONTEXT: AuthContextValue = {
  session: DEFAULT_UNAUTH_SESSION,
  loading: false,
  authenticated: false,
  oidcConfigured: false,
  ownerKey: ANONYMOUS_OWNER_ID,
  justVerifiedAuth: false,
  authNotice: null,
  dismissAuthNotice: () => {},
  migrationModalOpen: false,
  localDraftsCount: 0,
  hasPendingMigration: false,
  openMigrationModal: () => {},
  closeMigrationModal: () => {},
  confirmMigration: async () => ({
    backend: null,
    draftsMigrated: 0,
    draftConflictsSkipped: 0,
  }),
  dismissMigrationPrompt: async () => {},
  refreshSession: async () => {},
  logout: async () => {},
  beginLogin: () => {},
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return ctx;
}

export function useOptionalAuth(): AuthContextValue {
  return useContext(AuthContext) ?? FALLBACK_AUTH_CONTEXT;
}
