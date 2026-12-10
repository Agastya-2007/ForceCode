import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getBookmarks,
  migrateBookmarks,
  removeBookmark,
  upsertBookmark,
} from '../api/client';
import { ApiBookmarkItem } from '../types';

const BOOKMARKS_KEY = 'forcecode_bookmarks_v1';
const MIGRATED_FLAG_KEY = 'forcecode_bookmarks_migrated_v2';

function loadLocalBookmarks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function useBookmarks(handle?: string | null) {
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(loadLocalBookmarks);
  const [bookmarkItems, setBookmarkItems] = useState<ApiBookmarkItem[]>([]);
  const syncedRef = useRef(false);

  // Persist local cache mirror & sync/migrate with SQLite backend cleanly
  useEffect(() => {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarkedIds));
  }, [bookmarkedIds]);

  const refreshBookmarks = useCallback(async (signal?: AbortSignal) => {
    try {
      const localIds = loadLocalBookmarks();
      const alreadyMigrated = window.localStorage.getItem(MIGRATED_FLAG_KEY) === '1';

      if (!syncedRef.current && !alreadyMigrated && localIds.length > 0) {
        syncedRef.current = true;
        await migrateBookmarks(localIds);
        window.localStorage.setItem(MIGRATED_FLAG_KEY, '1');
      }

      const data = await getBookmarks({ handle }, signal);
      setBookmarkItems(data.items);
      const serverIds = data.items.map((item) => item.problem_id);
      setBookmarkedIds(serverIds);
    } catch {
      // Preserve local bookmarks gracefully if backend /api/bookmarks is unavailable
    }
  }, [handle]);

  useEffect(() => {
    const controller = new AbortController();
    refreshBookmarks(controller.signal);
    return () => controller.abort();
  }, [refreshBookmarks]);

  const bookmarksSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const toggleBookmark = useCallback((problemId: string, category = 'General') => {
    setBookmarkedIds((prev) => {
      const exists = prev.includes(problemId);
      if (exists) {
        removeBookmark(problemId)
          .then(() => {
            setBookmarkItems((items) => items.filter((item) => item.problem_id !== problemId));
          })
          .catch(() => {});
        return prev.filter((id) => id !== problemId);
      }
      upsertBookmark(problemId, { category, labels: [] })
        .then((saved) => {
          setBookmarkItems((items) => [
            saved,
            ...items.filter((i) => i.problem_id !== saved.problem_id),
          ]);
        })
        .catch(() => {});
      return [...prev, problemId];
    });
  }, []);

  const updateBookmarkMeta = useCallback(
    async (problemId: string, category: string, labels: string[]) => {
      const saved = await upsertBookmark(problemId, { category, labels });
      setBookmarkedIds((prev) => (prev.includes(problemId) ? prev : [...prev, problemId]));
      setBookmarkItems((items) => [
        saved,
        ...items.filter((item) => item.problem_id !== problemId),
      ]);
      return saved;
    },
    [],
  );

  const isBookmarked = useCallback(
    (problemId: string) => bookmarksSet.has(problemId),
    [bookmarksSet],
  );

  return {
    bookmarkedIds,
    bookmarkItems,
    bookmarksSet,
    toggleBookmark,
    updateBookmarkMeta,
    refreshBookmarks,
    isBookmarked,
  };
}
