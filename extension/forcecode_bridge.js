(function () {
  const ALLOWED_ORIGINS = new Set([
    'http://127.0.0.1:5173',
    'http://localhost:5173',
  ]);

  if (!ALLOWED_ORIGINS.has(window.location.origin)) return;

  function announceReady() {
    window.postMessage(
      {
        source: 'forcecode-extension',
        type: 'FORCECODE_EXTENSION_READY',
        version: '0.1.0',
      },
      window.location.origin,
    );
  }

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
    }
  });

  announceReady();
})();
