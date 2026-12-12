(function () {
  const ALLOWED_ORIGINS = new Set([
    'http://127.0.0.1:5173',
    'http://localhost:5173',
  ]);

  if (!ALLOWED_ORIGINS.has(window.location.origin)) return;

  function announceReady() {
    chrome.runtime.sendMessage({ type: 'REGISTER_FORCECODE_TAB' }).catch(() => {});
    window.postMessage(
      {
        source: 'forcecode-extension',
        type: 'FORCECODE_EXTENSION_READY',
        version: '0.2.1',
      },
      window.location.origin,
    );
  }

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === 'RELAY_SUBMISSION_DETECTED') {
      window.postMessage(
        {
          source: 'forcecode-extension',
          type: 'FORCECODE_SUBMISSION_DETECTED',
          intentId: msg.intentId,
          officialSubmissionId: msg.officialSubmissionId,
          browserHandle: msg.browserHandle || null,
        },
        window.location.origin,
      );
    }
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window || !ALLOWED_ORIGINS.has(event.origin)) return;
    const data = event.data;
    if (!data || data.source !== 'forcecode-web') return;

    if (data.type === 'FORCECODE_PING') {
      announceReady();
      return;
    }

    if (data.type === 'FORCECODE_IMPORT_PROBLEM') {
      chrome.runtime.sendMessage(
        {
          type: 'IMPORT_FROM_URL',
          problemId: data.problemId,
          url: data.url,
        },
        (res) => {
          window.postMessage(
            {
              source: 'forcecode-extension',
              type: 'FORCECODE_IMPORT_RESULT',
              requestId: data.requestId,
              ok: Boolean(res?.ok),
              code: res?.code || null,
              error: chrome.runtime.lastError?.message || res?.error || null,
              statement: res?.statement || null,
            },
            window.location.origin,
          );
        },
      );
      return;
    }

    if (data.type === 'FORCECODE_PREPARE_SUBMISSION') {
      chrome.runtime.sendMessage(
        {
          type: 'PREPARE_CF_SUBMISSION',
          payload: data.payload,
        },
        (res) => {
          window.postMessage(
            {
              source: 'forcecode-extension',
              type: 'FORCECODE_PREPARE_SUBMISSION_RESULT',
              requestId: data.requestId,
              ok: Boolean(res?.ok),
              code: res?.code || null,
              error: chrome.runtime.lastError?.message || res?.error || null,
              selectedCompiler: res?.selectedCompiler || null,
              actualHandle: res?.actualHandle || null,
              expectedHandle: res?.expectedHandle || null,
              availableCompilers: res?.availableCompilers || null,
            },
            window.location.origin,
          );
        },
      );
      return;
    }

    if (data.type === 'FORCECODE_IMPORT_SUBMISSION_SOURCE') {
      chrome.runtime.sendMessage(
        {
          type: 'IMPORT_SUBMISSION_SOURCE',
          payload: data.payload,
        },
        (res) => {
          window.postMessage(
            {
              source: 'forcecode-extension',
              type: 'FORCECODE_IMPORT_SUBMISSION_SOURCE_RESULT',
              requestId: data.requestId,
              ok: Boolean(res?.ok),
              code: res?.code || null,
              error: chrome.runtime.lastError?.message || res?.error || null,
              payload: res?.payload || null,
            },
            window.location.origin,
          );
        },
      );
    }
  });

  announceReady();
})();
