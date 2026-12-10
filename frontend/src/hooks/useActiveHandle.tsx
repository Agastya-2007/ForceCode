import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { getUserDashboard, syncUser } from '../api/client';
import { ApiUserDashboard, ApiUserProfile } from '../types';

const HANDLE_STORAGE_KEY = 'forcecode_active_handle_v1';

interface ActiveHandleContextValue {
  activeHandle: string;
  profile: ApiUserProfile | null;
  dashboard: ApiUserDashboard | null;
  loading: boolean;
  syncing: boolean;
  error: string | null;
  syncAndSelectHandle: (handle: string, incremental?: boolean) => Promise<ApiUserDashboard>;
  refreshCachedDashboard: () => Promise<void>;
  disconnectHandle: () => void;
}

const ActiveHandleContext = createContext<ActiveHandleContextValue | null>(null);

export function ActiveHandleProvider({ children }: { children: ReactNode }) {
  const [activeHandle, setActiveHandle] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return window.localStorage.getItem(HANDLE_STORAGE_KEY) ?? '';
  });
  const [dashboard, setDashboard] = useState<ApiUserDashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadCached = useCallback(async (handle: string, signal?: AbortSignal) => {
    if (!handle.trim()) {
      setDashboard(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getUserDashboard(handle, signal);
      setDashboard(data);
      setActiveHandle(data.profile.handle);
      window.localStorage.setItem(HANDLE_STORAGE_KEY, data.profile.handle);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setDashboard(null);
      setError(err instanceof Error ? err.message : 'Unable to load cached user profile.');
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!activeHandle) {
      setDashboard(null);
      return;
    }
    const controller = new AbortController();
    loadCached(activeHandle, controller.signal);
    return () => controller.abort();
  }, [activeHandle, loadCached]);

  const syncAndSelectHandle = useCallback(
    async (handle: string, incremental = true) => {
      const trimmed = handle.trim();
      setSyncing(true);
      setError(null);
      try {
        const res = await syncUser(trimmed, incremental);
        setDashboard(res.dashboard);
        setActiveHandle(res.dashboard.profile.handle);
        window.localStorage.setItem(HANDLE_STORAGE_KEY, res.dashboard.profile.handle);
        return res.dashboard;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to sync Codeforces user.';
        setError(msg);
        throw err;
      } finally {
        setSyncing(false);
      }
    },
    [],
  );

  const refreshCachedDashboard = useCallback(async () => {
    if (!activeHandle) return;
    await loadCached(activeHandle);
  }, [activeHandle, loadCached]);

  const disconnectHandle = useCallback(() => {
    window.localStorage.removeItem(HANDLE_STORAGE_KEY);
    setActiveHandle('');
    setDashboard(null);
    setError(null);
  }, []);

  return (
    <ActiveHandleContext.Provider
      value={{
        activeHandle,
        profile: dashboard?.profile ?? null,
        dashboard,
        loading,
        syncing,
        error,
        syncAndSelectHandle,
        refreshCachedDashboard,
        disconnectHandle,
      }}
    >
      {children}
    </ActiveHandleContext.Provider>
  );
}

export function useActiveHandle(): ActiveHandleContextValue {
  const ctx = useContext(ActiveHandleContext);
  if (!ctx) {
    throw new Error('useActiveHandle must be used within ActiveHandleProvider');
  }
  return ctx;
}
