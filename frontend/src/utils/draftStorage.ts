export const ANONYMOUS_OWNER_ID = 'local_default';

const DRAFT_PREFIX = 'fc_draft_';
const NOTES_V2_PREFIX = 'fc_notes_v2_';

function isKnownLanguage(lang: string): boolean {
  return (
    lang === 'cpp17' ||
    lang === 'cpp20' ||
    lang === 'python3' ||
    lang === 'pypy3' ||
    lang === 'java21'
  );
}

/**
 * Storage key for code editor drafts.
 * Keeps `fc_draft_<problemId>_<lang>` for anonymous local sessions and
 * isolates verified accounts under `fc_draft_<ownerKey>_<problemId>_<lang>`.
 */
export function getCodeDraftKey(
  ownerKey: string,
  problemId: string,
  language: string,
): string {
  if (!ownerKey || ownerKey === ANONYMOUS_OWNER_ID) {
    return `${DRAFT_PREFIX}${problemId}_${language}`;
  }
  return `${DRAFT_PREFIX}${ownerKey}_${problemId}_${language}`;
}

/**
 * Storage key for the local fallback mirror of problem notes.
 */
export function getNoteMirrorKey(ownerKey: string, problemId: string): string {
  if (!ownerKey || ownerKey === ANONYMOUS_OWNER_ID) {
    return `${NOTES_V2_PREFIX}${problemId}`;
  }
  return `${NOTES_V2_PREFIX}${ownerKey}_${problemId}`;
}

interface ParsedAnonymousDraft {
  sourceKey: string;
  problemId: string;
  language: string;
  value: string;
}

function collectAnonymousDrafts(): ParsedAnonymousDraft[] {
  if (typeof window === 'undefined') return [];
  const results: ParsedAnonymousDraft[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith(DRAFT_PREFIX)) continue;
    const rest = key.slice(DRAFT_PREFIX.length);
    // Scoped owner drafts contain prefixes like cf:... before problemId_lang
    if (rest.startsWith('cf:')) continue;
    const lastUnderscore = rest.lastIndexOf('_');
    if (lastUnderscore <= 0) continue;
    const problemId = rest.slice(0, lastUnderscore);
    const language = rest.slice(lastUnderscore + 1);
    if (!isKnownLanguage(language)) continue;
    const value = window.localStorage.getItem(key);
    if (value !== null) {
      results.push({ sourceKey: key, problemId, language, value });
    }
  }
  return results;
}

/**
 * Counts how many anonymous local code drafts exist in localStorage that are not
 * yet copied into `targetOwnerKey`.
 */
export function countUnmigratedLocalDrafts(targetOwnerKey: string): number {
  if (typeof window === 'undefined' || !targetOwnerKey || targetOwnerKey === ANONYMOUS_OWNER_ID) {
    return 0;
  }
  return collectAnonymousDrafts().filter((draft) => {
    const destKey = getCodeDraftKey(targetOwnerKey, draft.problemId, draft.language);
    return window.localStorage.getItem(destKey) === null;
  }).length;
}

/**
 * Atomically copies (without overwriting conflicts) anonymous localStorage code drafts
 * and note mirrors into the verified account namespace. Existing destination keys are kept.
 */
export function migrateLocalBrowserDrafts(targetOwnerKey: string): {
  migratedDrafts: number;
  skippedConflicts: number;
} {
  if (typeof window === 'undefined' || !targetOwnerKey || targetOwnerKey === ANONYMOUS_OWNER_ID) {
    return { migratedDrafts: 0, skippedConflicts: 0 };
  }

  let migratedDrafts = 0;
  let skippedConflicts = 0;

  for (const draft of collectAnonymousDrafts()) {
    const destKey = getCodeDraftKey(targetOwnerKey, draft.problemId, draft.language);
    if (window.localStorage.getItem(destKey) !== null) {
      skippedConflicts += 1;
      continue;
    }
    window.localStorage.setItem(destKey, draft.value);
    window.localStorage.removeItem(draft.sourceKey);
    migratedDrafts += 1;
  }

  // Also migrate un-scoped note fallback mirrors without overwriting verified notes
  const noteKeys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const key = window.localStorage.key(i);
    if (!key || !key.startsWith(NOTES_V2_PREFIX)) continue;
    const rest = key.slice(NOTES_V2_PREFIX.length);
    if (!rest.startsWith('cf:')) {
      noteKeys.push(key);
    }
  }
  for (const key of noteKeys) {
    const problemId = key.slice(NOTES_V2_PREFIX.length);
    const destKey = getNoteMirrorKey(targetOwnerKey, problemId);
    const val = window.localStorage.getItem(key);
    if (val !== null && window.localStorage.getItem(destKey) === null) {
      window.localStorage.setItem(destKey, val);
    }
    window.localStorage.removeItem(key);
  }

  return { migratedDrafts, skippedConflicts };
}
