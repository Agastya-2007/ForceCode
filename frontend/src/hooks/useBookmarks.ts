import { useCallback, useEffect, useMemo, useState } from 'react';

const BOOKMARKS_KEY = 'forcecode_bookmarks_v1';

function loadInitialBookmarks(): string[] {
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

export function useBookmarks() {
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(loadInitialBookmarks);

  useEffect(() => {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(bookmarkedIds));
  }, [bookmarkedIds]);

  const bookmarksSet = useMemo(() => new Set(bookmarkedIds), [bookmarkedIds]);

  const toggleBookmark = useCallback((problemId: string) => {
    setBookmarkedIds((prev) =>
      prev.includes(problemId)
        ? prev.filter((id) => id !== problemId)
        : [...prev, problemId],
    );
  }, []);

  const isBookmarked = useCallback(
    (problemId: string) => bookmarksSet.has(problemId),
    [bookmarksSet],
  );

  return { bookmarkedIds, bookmarksSet, toggleBookmark, isBookmarked };
}
