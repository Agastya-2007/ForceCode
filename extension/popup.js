const connPill = document.getElementById('conn-pill');
const tabInfo = document.getElementById('tab-info');
const importBtn = document.getElementById('import-btn');
const statusMsg = document.getElementById('status-msg');

const CF_PROBLEM_RE =
  /^https:\/\/codeforces\.com\/(?:problemset\/problem\/\d+\/[A-Za-z0-9]+|contest\/\d+\/problem\/[A-Za-z0-9]+|gym\/\d+\/problem\/[A-Za-z0-9]+|problemsets\/acmsguru\/problem\/\d+\/[A-Za-z0-9]+)/;

let currentTab = null;

function setStatus(text, kind) {
  statusMsg.textContent = text;
  statusMsg.className = kind ? `status ${kind}` : 'status';
}

chrome.runtime.sendMessage({ type: 'GET_HEALTH' }, (res) => {
  if (res?.ok) {
    connPill.textContent = `Connected (${res.data?.problems_count ?? 0})`;
    connPill.className = 'pill ok';
  } else {
    connPill.textContent = 'Backend Offline';
    connPill.className = 'pill err';
  }
});

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  currentTab = tabs?.[0] || null;
  const url = currentTab?.url || '';
  if (CF_PROBLEM_RE.test(url)) {
    tabInfo.textContent = currentTab.title || url;
    importBtn.disabled = false;
  } else {
    tabInfo.textContent = 'Open a public Codeforces problem or Gym page to import.';
    importBtn.disabled = true;
  }
});

importBtn.addEventListener('click', () => {
  if (!currentTab?.id) return;
  importBtn.disabled = true;
  importBtn.textContent = 'Importing statement...';
  setStatus('Extracting statement, math, and samples...', '');

  chrome.tabs.sendMessage(currentTab.id, { type: 'EXTRACT_PROBLEM' }, (extracted) => {
    if (chrome.runtime.lastError || !extracted?.ok) {
      importBtn.disabled = false;
      importBtn.textContent = 'Import Current Problem';
      setStatus(
        extracted?.error || 'Reload the Codeforces problem tab and try again.',
        'err',
      );
      return;
    }

    chrome.runtime.sendMessage(
      {
        type: 'SAVE_STATEMENT',
        problemId: extracted.problemId,
        payload: extracted.payload,
      },
      (saveRes) => {
        importBtn.disabled = false;
        importBtn.textContent = 'Import Current Problem';
        if (saveRes?.ok) {
          setStatus(`Imported ${extracted.problemId} (${extracted.payload.samples.length} samples).`, 'ok');
        } else {
          setStatus(saveRes?.error || 'Failed to save statement.', 'err');
        }
      },
    );
  });
});
