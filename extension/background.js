const API_BASE = 'http://127.0.0.1:8000';
const PUBLIC_CF_URL_RE =
  /^https:\/\/codeforces\.com\/(?:problemset\/problem\/\d+\/[A-Za-z0-9]+|contest\/\d+\/problem\/[A-Za-z0-9]+|gym\/\d+\/problem\/[A-Za-z0-9]+|problemsets\/acmsguru\/problem\/\d+\/[A-Za-z0-9]+)\/?$/;
const CF_SUBMIT_URL_RE =
  /^https:\/\/codeforces\.com\/(?:problemset\/submit|contest\/\d+\/submit|gym\/\d+\/submit)\/?$/;
const CF_SUBMISSION_URL_RE =
  /^https:\/\/codeforces\.com\/(?:contest\/\d+\/submission\/\d+|gym\/\d+\/submission\/\d+|problemset\/submission\/\d+\/\d+)\/?$/;
const CF_POST_SUBMIT_RE =
  /^https:\/\/codeforces\.com\/(?:problemset\/status|contest\/\d+\/my|gym\/\d+\/my|contest\/\d+\/submission\/\d+|gym\/\d+\/submission\/\d+|problemset\/submission\/\d+\/\d+)/;

// Ephemeral in-memory map of active submit handoff tabs (no cookies/credentials stored)
const activeSubmitTabs = new Map();
let lastForceCodeTabId = null;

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

async function prepareCodeforcesSubmission(payload, senderTabId) {
  if (!CF_SUBMIT_URL_RE.test(payload?.submitUrl || '')) {
    return { ok: false, code: 'INVALID_URL', error: 'Unsupported Codeforces submit URL.' };
  }

  if (senderTabId) lastForceCodeTabId = senderTabId;

  try {
    // Open foreground tab so user immediately sees Cloudflare/account/form status and reviews code
    const tab = await chrome.tabs.create({ url: payload.submitUrl, active: true });
    await waitForTabComplete(tab.id);

    let result;
    const helperPayload = {
      type: 'PREFILL_SUBMISSION',
      expectedHandle: payload.expectedHandle,
      problemId: payload.problemId,
      problemIndex: payload.problemIndex,
      languageId: payload.languageId,
      languageLabel: payload.languageLabel,
      targetMode: payload.targetMode,
      sourceCode: payload.sourceCode,
    };

    try {
      result = await chrome.tabs.sendMessage(tab.id, helperPayload);
    } catch {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['cf_submit_helper.js'] });
      result = await chrome.tabs.sendMessage(tab.id, helperPayload);
    }

    if (result?.ok) {
      activeSubmitTabs.set(tab.id, {
        intentId: payload.intentId,
        expectedHandle: payload.expectedHandle,
        problemId: payload.problemId,
        contestId: payload.contestId,
        problemIndex: payload.problemIndex,
        forcecodeTabId: senderTabId || lastForceCodeTabId,
      });
    }

    return { ...(result || { ok: false, error: 'Pre-fill failed.' }), cfTabId: tab.id };
  } catch (err) {
    return {
      ok: false,
      code: 'PREFILL_FAILED',
      error: err instanceof Error ? err.message : 'Failed to open Codeforces submission page.',
    };
  }
}

async function importSubmissionSourceFromUrl(payload) {
  if (!CF_SUBMISSION_URL_RE.test(payload?.submissionUrl || '')) {
    return { ok: false, code: 'INVALID_URL', error: 'Invalid official Codeforces submission URL.' };
  }

  let createdTabId = null;
  try {
    const tab = await chrome.tabs.create({ url: payload.submissionUrl, active: false });
    createdTabId = tab.id;
    await waitForTabComplete(tab.id);

    const extractMsg = {
      type: 'EXTRACT_SUBMISSION_SOURCE',
      expectedHandle: payload.expectedHandle,
      submissionId: payload.submissionId,
      problemId: payload.problemId,
      contestId: payload.contestId,
    };

    let extracted;
    try {
      extracted = await chrome.tabs.sendMessage(tab.id, extractMsg);
    } catch {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['cf_submit_helper.js'] });
      extracted = await chrome.tabs.sendMessage(tab.id, extractMsg);
    }

    if (!extracted?.ok) {
      if (extracted?.code === 'CLOUDFLARE_CHALLENGE' || extracted?.code === 'CF_SESSION_EXPIRED') {
        await chrome.tabs.update(tab.id, { active: true });
      } else if (createdTabId !== null) {
        chrome.tabs.remove(createdTabId).catch(() => {});
      }
      return extracted || { ok: false, error: 'Unable to extract submission source.' };
    }

    if (createdTabId !== null) {
      chrome.tabs.remove(createdTabId).catch(() => {});
    }
    return extracted;
  } catch (err) {
    return {
      ok: false,
      code: 'SOURCE_IMPORT_FAILED',
      error: err instanceof Error ? err.message : 'Unable to import submission source.',
    };
  }
}

// Automatically detect when a tracked submit tab redirects after user clicks Submit on Codeforces
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' || !tab?.url) return;
  const tracked = activeSubmitTabs.get(tabId);
  if (!tracked || !CF_POST_SUBMIT_RE.test(tab.url)) return;

  try {
    let detected;
    try {
      detected = await chrome.tabs.sendMessage(tabId, {
        type: 'EXTRACT_RECENT_SUBMIT_ID',
        expectedHandle: tracked.expectedHandle,
        problemId: tracked.problemId,
        contestId: tracked.contestId,
        problemIndex: tracked.problemIndex,
      });
    } catch {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['cf_submit_helper.js'] });
      detected = await chrome.tabs.sendMessage(tabId, {
        type: 'EXTRACT_RECENT_SUBMIT_ID',
        expectedHandle: tracked.expectedHandle,
        problemId: tracked.problemId,
        contestId: tracked.contestId,
        problemIndex: tracked.problemIndex,
      });
    }

    if (detected?.ok && detected.officialSubmissionId) {
      activeSubmitTabs.delete(tabId);
      const targetTab = tracked.forcecodeTabId || lastForceCodeTabId;
      if (targetTab) {
        chrome.tabs.sendMessage(targetTab, {
          type: 'RELAY_SUBMISSION_DETECTED',
          intentId: tracked.intentId,
          officialSubmissionId: detected.officialSubmissionId,
          browserHandle: detected.actualHandle,
        }).catch(() => {});
      }
    }
  } catch {
    // Graceful no-op if tab navigated away or closed
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  activeSubmitTabs.delete(tabId);
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'REGISTER_FORCECODE_TAB' && sender?.tab?.id) {
    lastForceCodeTabId = sender.tab.id;
    sendResponse({ ok: true });
    return false;
  }

  if (msg?.type === 'FOCUS_FORCECODE_TAB') {
    if (lastForceCodeTabId) {
      chrome.tabs.update(lastForceCodeTabId, { active: true }).catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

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

  if (msg?.type === 'PREPARE_CF_SUBMISSION') {
    prepareCodeforcesSubmission(msg.payload, sender?.tab?.id || null).then(sendResponse);
    return true;
  }

  if (msg?.type === 'IMPORT_SUBMISSION_SOURCE') {
    importSubmissionSourceFromUrl(msg.payload).then(sendResponse);
    return true;
  }

  return false;
});
