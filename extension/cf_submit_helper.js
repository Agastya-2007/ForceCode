(function () {
  if (window.__forcecodeSubmitHelperLoaded) return;
  window.__forcecodeSubmitHelperLoaded = true;

  function isCloudflareChallenge() {
    const title = (document.title || '').toLowerCase();
    return (
      title.includes('just a moment') ||
      Boolean(document.querySelector('#challenge-running, #challenge-stage, .cf-browser-verification'))
    );
  }

  function getLoggedInHandle() {
    const enterLink = document.querySelector('#header .lang-chooser a[href^="/enter"]');
    const profileLinks = Array.from(
      document.querySelectorAll('#header .lang-chooser a[href^="/profile/"], #header a[href^="/profile/"]'),
    );
    const activeProfile = profileLinks.find((a) => {
      const text = (a.textContent || '').trim();
      const href = a.getAttribute('href') || '';
      return text.length > 0 && href.startsWith('/profile/');
    });
    if (activeProfile) {
      const href = activeProfile.getAttribute('href') || '';
      const rawHandle = decodeURIComponent(href.replace(/^\/profile\//, '').split('/')[0] || '');
      if (rawHandle) return rawHandle;
      return (activeProfile.textContent || '').trim() || null;
    }
    if (enterLink) return null;
    return null;
  }

  function isLoginPage() {
    return window.location.pathname.startsWith('/enter') || Boolean(document.querySelector('#enterForm'));
  }

  function injectBanner(title, detail, kind) {
    const existing = document.getElementById('forcecode-companion-banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'forcecode-companion-banner';
    const isErr = kind === 'error';
    const isOk = kind === 'success';
    banner.style.cssText = [
      'margin: 10px 0 14px 0',
      'padding: 12px 14px',
      'border-radius: 10px',
      'font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      'font-size: 13px',
      'display: flex',
      'align-items: center',
      'justify-content: space-between',
      'gap: 12px',
      `background: ${isErr ? '#261214' : isOk ? '#0f231b' : '#161412'}`,
      `border: 1px solid ${isErr ? '#f87171' : isOk ? '#3ecf8e' : '#ff9a36'}`,
      'color: #f4f3f5',
      'box-shadow: 0 8px 24px rgba(0,0,0,0.35)',
    ].join(';');

    const textWrap = document.createElement('div');
    const strong = document.createElement('div');
    strong.style.cssText = `font-weight: 700; color: ${isErr ? '#fca5a5' : isOk ? '#6ee7b7' : '#ffdb9f'};`;
    strong.textContent = `ForceCode Companion: ${title}`;

    const sub = document.createElement('div');
    sub.style.cssText = 'margin-top: 3px; font-size: 12px; color: #cbd5e1;';
    sub.textContent = detail;

    textWrap.appendChild(strong);
    textWrap.appendChild(sub);
    banner.appendChild(textWrap);

    if (kind === 'success') {
      const returnBtn = document.createElement('button');
      returnBtn.type = 'button';
      returnBtn.textContent = 'Return to ForceCode';
      returnBtn.style.cssText = [
        'padding: 7px 12px',
        'border-radius: 8px',
        'border: 1px solid rgba(255,219,159,0.35)',
        'background: linear-gradient(135deg, #ff9a36, #f47919)',
        'color: #08090b',
        'font-weight: 700',
        'font-size: 12px',
        'cursor: pointer',
        'white-space: nowrap',
      ].join(';');
      returnBtn.addEventListener('click', () => {
        chrome.runtime.sendMessage({ type: 'FOCUS_FORCECODE_TAB' });
      });
      banner.appendChild(returnBtn);
    }

    const host =
      document.querySelector('form.submit-form') ||
      document.querySelector('.datatable') ||
      document.querySelector('#pageContent') ||
      document.body;
    if (host && host.parentElement && host.tagName === 'FORM') {
      host.parentElement.insertBefore(banner, host);
    } else if (host) {
      host.prepend(banner);
    }
  }

  function matchCompilerOption(selectEl, languageId) {
    const options = Array.from(selectEl.options || []);
    const rules = {
      cpp20: [/\bC\+\+\s*20\b/i, /\bG\+\+\s*20\b/i],
      cpp17: [/\bC\+\+\s*17\b/i, /\bG\+\+\s*17\b/i],
      python3: [/^Python\s*3\b/i, /\bPython\s*3\./i],
      pypy3: [/^PyPy\s*3\b/i, /\bPyPy\s*3-/i],
      java21: [/\bJava\s*21\b/i, /\bJava\s*17\b/i, /\bJava\s*11\b/i, /\bJava\s*8\b/i, /^Java\b/i],
    };

    const patterns = rules[languageId] || [];
    for (const pattern of patterns) {
      const match = options.find((opt) => pattern.test((opt.textContent || '').trim()));
      if (match) {
        return { ok: true, option: match, options: options.map((o) => o.textContent.trim()) };
      }
    }
    return { ok: false, option: null, options: options.map((o) => o.textContent.trim()) };
  }

  function handlePrefillSubmission(msg) {
    if (isCloudflareChallenge()) {
      return {
        ok: false,
        code: 'CLOUDFLARE_CHALLENGE',
        error: 'Cloudflare check detected on Codeforces. Complete verification in this tab and retry.',
      };
    }

    const actualHandle = getLoggedInHandle();
    if (!actualHandle || isLoginPage()) {
      injectBanner(
        'Codeforces Login Required',
        `Sign in as @${msg.expectedHandle} on Codeforces first, then retry submitting from ForceCode.`,
        'error',
      );
      return {
        ok: false,
        code: 'CF_SESSION_EXPIRED',
        error: `Not signed in to Codeforces in your browser. Please log in as @${msg.expectedHandle} and retry.`,
      };
    }

    if (actualHandle.toLowerCase() !== String(msg.expectedHandle || '').trim().toLowerCase()) {
      injectBanner(
        'Account Mismatch Blocked',
        `Chrome is logged in as @${actualHandle}, but ForceCode is verified as @${msg.expectedHandle}. Switch accounts on Codeforces before submitting.`,
        'error',
      );
      return {
        ok: false,
        code: 'ACCOUNT_MISMATCH',
        expectedHandle: msg.expectedHandle,
        actualHandle,
        error: `Account mismatch: Chrome is signed in to Codeforces as @${actualHandle}, while ForceCode is verified as @${msg.expectedHandle}. Pre-fill blocked for your safety.`,
      };
    }

    const form = document.querySelector('form.submit-form, form[action*="submit"]');
    if (!form) {
      return {
        ok: false,
        code: 'FORM_MISSING',
        error: 'Official Codeforces submit form was not found on this page (contest may require registration or be restricted).',
      };
    }

    // 1. Populate problem code / index
    const problemCodeInput = form.querySelector('input[name="submittedProblemCode"]');
    const problemIndexSelect = form.querySelector('select[name="submittedProblemIndex"], input[name="submittedProblemIndex"]');

    if (msg.targetMode === 'problemset' && problemCodeInput) {
      problemCodeInput.value = msg.problemId;
      problemCodeInput.dispatchEvent(new Event('input', { bubbles: true }));
      problemCodeInput.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (problemIndexSelect) {
      const targetIdx = String(msg.problemIndex || '').trim().toUpperCase();
      if (problemIndexSelect.tagName === 'SELECT') {
        const matchOpt = Array.from(problemIndexSelect.options).find(
          (o) => o.value.trim().toUpperCase() === targetIdx,
        );
        if (!matchOpt) {
          return {
            ok: false,
            code: 'PROBLEM_NOT_IN_FORM',
            error: `Problem ${targetIdx} is not selectable on this Codeforces submit page.`,
          };
        }
        problemIndexSelect.value = matchOpt.value;
      } else {
        problemIndexSelect.value = targetIdx;
      }
      problemIndexSelect.dispatchEvent(new Event('change', { bubbles: true }));
    } else {
      return {
        ok: false,
        code: 'FORM_MISSING',
        error: 'Could not locate the Codeforces problem input field.',
      };
    }

    // 2. Dynamically match compiler option (never silently swap standards)
    const programSelect = form.querySelector('select[name="programTypeId"]');
    if (!programSelect) {
      return {
        ok: false,
        code: 'FORM_MISSING',
        error: 'Compiler dropdown (programTypeId) was not found on Codeforces.',
      };
    }

    const compilerMatch = matchCompilerOption(programSelect, msg.languageId);
    if (!compilerMatch.ok || !compilerMatch.option) {
      injectBanner(
        'Compiler Not Available',
        `Could not find an exact compiler match for ${msg.languageLabel}. Select a compiler manually below.`,
        'error',
      );
      return {
        ok: false,
        code: 'COMPILER_NOT_FOUND',
        availableCompilers: compilerMatch.options,
        error: `Could not match '${msg.languageLabel}' dynamically in Codeforces compiler options without switching standards.`,
      };
    }

    programSelect.value = compilerMatch.option.value;
    programSelect.dispatchEvent(new Event('change', { bubbles: true }));

    // 3. Populate source code reliably without breaking plain textarea or Ace toggle
    const toggleEditor = document.getElementById('toggleEditorCheckbox');
    if (toggleEditor && toggleEditor.checked) {
      toggleEditor.click();
    }

    const sourceTextarea =
      document.getElementById('sourceCodeTextarea') ||
      form.querySelector('textarea[name="source"]');
    if (!sourceTextarea) {
      return {
        ok: false,
        code: 'FORM_MISSING',
        error: 'Source code textarea was not found on Codeforces.',
      };
    }

    sourceTextarea.value = msg.sourceCode;
    sourceTextarea.dispatchEvent(new Event('input', { bubbles: true }));
    sourceTextarea.dispatchEvent(new Event('change', { bubbles: true }));

    injectBanner(
      `Ready for @${actualHandle} (${msg.problemId})`,
      `Selected ${compilerMatch.option.textContent.trim()} and populated your code. Review carefully, complete any CAPTCHA, and click Codeforces' Submit button yourself.`,
      'info',
    );

    const submitBtn = form.querySelector('#singlePageSubmitButton, input[type="submit"].submit');
    if (submitBtn) {
      submitBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }

    return {
      ok: true,
      actualHandle,
      selectedCompiler: compilerMatch.option.textContent.trim(),
    };
  }

  function handleExtractRecentSubmitId(msg) {
    if (isCloudflareChallenge()) {
      return { ok: false, code: 'CLOUDFLARE_CHALLENGE' };
    }
    const actualHandle = getLoggedInHandle();
    const expectedLower = String(msg.expectedHandle || '').trim().toLowerCase();
    if (!actualHandle || actualHandle.toLowerCase() !== expectedLower) {
      return { ok: false, code: 'HANDLE_UNCONFIRMED' };
    }

    const urlMatch = window.location.pathname.match(/\/submission\/(\d+)/);
    if (urlMatch) {
      const subId = Number(urlMatch[1]);
      if (subId > 0) {
        injectBanner(
          `Submission #${subId} Detected`,
          'ForceCode is now tracking your official judging verdict.',
          'success',
        );
        return { ok: true, officialSubmissionId: subId, actualHandle };
      }
    }

    // Parse top rows of /my or /problemset/status table matching user + problem
    const targetIdx = String(msg.problemIndex || '').trim().toUpperCase();
    const targetCid = msg.contestId ? String(msg.contestId) : '';
    const rows = Array.from(document.querySelectorAll('table.status-frame-datatable tr[data-submission-id]'));
    for (const row of rows.slice(0, 8)) {
      const rawId = row.getAttribute('data-submission-id');
      const subId = rawId ? Number(rawId) : 0;
      if (!subId) continue;

      const authorLink = row.querySelector('td.status-party-cell a[href^="/profile/"]');
      const rowAuthor = authorLink ? (authorLink.textContent || '').trim().toLowerCase() : '';
      if (rowAuthor && rowAuthor !== expectedLower) continue;

      const probLink = row.querySelector('td[data-problemId] a, td.status-verdict-cell, td a[href*="/problem/"]');
      const probHref = probLink ? probLink.getAttribute('href') || '' : '';
      const rowText = row.textContent || '';
      const matchesProblem =
        (targetCid && probHref.includes(`/${targetCid}/`) && probHref.toUpperCase().endsWith(`/${targetIdx}`)) ||
        rowText.includes(`${targetCid}${targetIdx}`) ||
        rowText.includes(`${targetIdx} -`);
      if (!matchesProblem) continue;

      injectBanner(
        `Submission #${subId} Detected`,
        'Linked to your ForceCode workspace. Return to ForceCode to view live judging progress.',
        'success',
      );
      return { ok: true, officialSubmissionId: subId, actualHandle };
    }

    return { ok: false, code: 'SUBMISSION_ID_NOT_FOUND' };
  }

  function extractFormattedSourceFromElement(sourcePre) {
    if (!sourcePre) return '';

    // Google code-prettify (used by Codeforces on #program-source-text) splits
    // lines into <ol class="linenums"><li>...</li></ol> without \n delimiters
    // between <li> nodes, so plain sourcePre.textContent collapses everything
    // onto a single line. Reconstruct line breaks per <li> cleanly.
    const listItems = sourcePre.querySelectorAll('ol.linenums > li, ol > li');
    if (listItems.length > 0) {
      const lines = Array.from(listItems).map((li) => {
        const raw = (li.textContent || '')
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n')
          .replace(/\u00a0/g, ' ');
        // Strip at most one trailing newline wrapper inside the <li>
        return raw.replace(/\n$/, '');
      });
      return lines.join('\n');
    }

    return (sourcePre.textContent || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ');
  }

  function handleExtractSubmissionSource(msg) {
    if (isCloudflareChallenge()) {
      return {
        ok: false,
        code: 'CLOUDFLARE_CHALLENGE',
        error: 'Cloudflare challenge detected. Complete verification in the Codeforces tab and try again.',
      };
    }

    const loggedInHandle = getLoggedInHandle();
    const expectedLower = String(msg.expectedHandle || '').trim().toLowerCase();
    if (!loggedInHandle || isLoginPage()) {
      return {
        ok: false,
        code: 'CF_SESSION_EXPIRED',
        error: `Please sign in as @${msg.expectedHandle} on Codeforces to inspect private submission source code.`,
      };
    }
    if (loggedInHandle.toLowerCase() !== expectedLower) {
      return {
        ok: false,
        code: 'ACCOUNT_MISMATCH',
        error: `Chrome is logged in as @${loggedInHandle}, which does not match verified ForceCode account @${msg.expectedHandle}.`,
      };
    }

    // Parse author handle from submission metadata table
    const authorAnchor = document.querySelector(
      '.datatable table a[href^="/profile/"], table.rtable a[href^="/profile/"]',
    );
    const authorHandle = authorAnchor ? (authorAnchor.textContent || '').trim() : '';
    if (!authorHandle || authorHandle.toLowerCase() !== expectedLower) {
      return {
        ok: false,
        code: 'AUTHOR_MISMATCH',
        error: `Only your own official submissions can be imported into ForceCode (author: ${authorHandle || 'unknown'}).`,
      };
    }

    const sourcePre = document.getElementById('program-source-text');
    if (!sourcePre) {
      return {
        ok: false,
        code: 'SOURCE_UNAVAILABLE',
        error: 'Codeforces did not render submission source code on this page (it may be restricted during an active contest).',
      };
    }

    const sourceCode = extractFormattedSourceFromElement(sourcePre);
    if (!sourceCode.trim()) {
      return {
        ok: false,
        code: 'SOURCE_UNAVAILABLE',
        error: 'Submission source code element was empty.',
      };
    }

    const cells = Array.from(document.querySelectorAll('.datatable table tr:nth-child(2) td'));
    const langCellText = cells[3] ? (cells[3].textContent || '').trim() : '';

    return {
      ok: true,
      payload: {
        submission_id: Number(msg.submissionId),
        problem_id: msg.problemId,
        contest_id: msg.contestId ?? null,
        author_handle: authorHandle,
        programming_language: langCellText,
        source_code: sourceCode,
        source_url: window.location.href.split('?')[0],
      },
    };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'PREFILL_SUBMISSION') {
      sendResponse(handlePrefillSubmission(msg));
      return true;
    }
    if (msg?.type === 'EXTRACT_RECENT_SUBMIT_ID') {
      sendResponse(handleExtractRecentSubmitId(msg));
      return true;
    }
    if (msg?.type === 'EXTRACT_SUBMISSION_SOURCE') {
      sendResponse(handleExtractSubmissionSource(msg));
      return true;
    }
    return false;
  });
})();
