const API_BASE = 'http://127.0.0.1:8000';
const PUBLIC_CF_URL_RE =
  /^https:\/\/codeforces\.com\/(?:problemset\/problem\/\d+\/[A-Za-z0-9]+|contest\/\d+\/problem\/[A-Za-z0-9]+|gym\/\d+\/problem\/[A-Za-z0-9]+|problemsets\/acmsguru\/problem\/\d+\/[A-Za-z0-9]+)\/?$/;

// Reserved extension hooks for future approved phases (not implemented yet):
// - Phase 9: Official submission pre-fill & user-confirmed submission handoff
// - Future: Permitted historical submitted source code inspection from user's active session

async function saveStatementToBackend(problemId, payload) {
  if (!problemId || !payload?.source_url || !PUBLIC_CF_URL_RE.test(payload.source_url)) {
    return { ok: false, code: 'INVALID_URL', error: 'Invalid or restricted Codeforces problem URL.' };
  }

  try {
    const resp = await fetch(`${API_BASE}/api/problems/${encodeURIComponent(problemId)}/statement`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-ForceCode-Client': 'forcecode-extension',
      },
      body: JSON.stringify(payload),
    });

    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      return {
        ok: false,
        code: 'BACKEND_ERROR',
        error: body?.detail || `ForceCode backend returned HTTP ${resp.status}`,
      };
    }
    return { ok: true, statement: body };
  } catch {
    return {
      ok: false,
      code: 'BACKEND_OFFLINE',
      error: 'Unable to reach ForceCode backend at http://127.0.0.1:8000. Ensure FastAPI is running.',
    };
  }
}

function waitForTabComplete(tabId, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error('Timed out waiting for Codeforces page to finish loading.'));
    }, timeoutMs);

    function listener(updatedId, changeInfo) {
      if (updatedId === tabId && changeInfo.status === 'complete') {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function importFromUrl(problemId, url) {
  if (!PUBLIC_CF_URL_RE.test(url || '')) {
    return { ok: false, code: 'INVALID_URL', error: 'Unsupported or restricted Codeforces URL.' };
  }

  let createdTabId = null;
  try {
    const tab = await chrome.tabs.create({ url, active: false });
    createdTabId = tab.id;
    await waitForTabComplete(tab.id);

    // Ensure extractor is present (content_scripts auto-inject, fallback executeScript if needed)
    let extracted;
    try {
      extracted = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PROBLEM' });
    } catch {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['cf_extractor.js'] });
      extracted = await chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_PROBLEM' });
    }

    if (!extracted || !extracted.ok) {
      if (extracted?.code === 'CLOUDFLARE_CHALLENGE') {
        await chrome.tabs.update(tab.id, { active: true });
        return {
          ok: false,
          code: 'CLOUDFLARE_CHALLENGE',
          error: 'Cloudflare check detected. Complete verification in the opened Codeforces tab, then click "Send to ForceCode".',
        };
      }
      return {
        ok: false,
        code: extracted?.code || 'EXTRACT_FAILED',
        error: extracted?.error || 'Could not extract problem statement.',
      };
    }

    const saved = await saveStatementToBackend(problemId || extracted.problemId, extracted.payload);
    if (saved.ok && createdTabId !== null) {
      chrome.tabs.remove(createdTabId).catch(() => {});
    }
    return saved;
  } catch (err) {
    return {
      ok: false,
      code: 'IMPORT_FAILED',
      error: err instanceof Error ? err.message : 'Extension import failed.',
    };
  }
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'GET_HEALTH') {
    fetch(`${API_BASE}/api/health`)
      .then((r) => r.json().then((data) => sendResponse({ ok: r.ok, data })))
      .catch(() => sendResponse({ ok: false, error: 'Backend offline' }));
    return true;
  }

  if (msg?.type === 'SAVE_STATEMENT') {
    saveStatementToBackend(msg.problemId, msg.payload).then(sendResponse);
    return true;
  }

  if (msg?.type === 'IMPORT_FROM_URL') {
    importFromUrl(msg.problemId, msg.url).then(sendResponse);
    return true;
  }

  return false;
});
