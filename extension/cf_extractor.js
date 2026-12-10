(function () {
  if (window.__forcecodeExtractorLoaded) return;
  window.__forcecodeExtractorLoaded = true;

  function parseProblemContext(urlStr) {
    try {
      const u = new URL(urlStr);
      if (u.hostname !== 'codeforces.com') return null;
      const parts = u.pathname.replace(/^\/+|\/+$/g, '').split('/');
      if (parts[0] === 'problemset' && parts[1] === 'problem' && parts.length >= 4) {
        return { problemId: `${parts[2]}${parts[3]}`, sourceUrl: `https://codeforces.com/problemset/problem/${parts[2]}/${parts[3]}` };
      }
      if ((parts[0] === 'contest' || parts[0] === 'gym') && parts[2] === 'problem' && parts.length >= 4) {
        return { problemId: `${parts[1]}${parts[3]}`, sourceUrl: `https://codeforces.com/${parts[0]}/${parts[1]}/problem/${parts[3]}` };
      }
      if (parts[0] === 'problemsets' && parts[1] === 'acmsguru' && parts[2] === 'problem' && parts.length >= 5) {
        return { problemId: `acmsguru-${parts[4]}`, sourceUrl: `https://codeforces.com/problemsets/acmsguru/problem/${parts[3]}/${parts[4]}` };
      }
      return null;
    } catch {
      return null;
    }
  }

  function cleanSectionClone(node) {
    const clone = node.cloneNode(true);

    // 1. Convert MathJax v2 <script type="math/tex"> back into TeX delimiters
    clone.querySelectorAll('script[type^="math/tex"]').forEach((scriptEl) => {
      const tex = (scriptEl.textContent || '').trim();
      const isDisplay = (scriptEl.getAttribute('type') || '').includes('mode=display');
      const replacement = document.createTextNode(isDisplay ? `$$${tex}$$` : `$${tex}$`);
      scriptEl.replaceWith(replacement);
    });

    // 2. Remove MathJax v2 visual spans that duplicate the script TeX
    clone.querySelectorAll('.MathJax, .MathJax_Preview, .MathJax_Display, .MJX_Assistive_MathML').forEach((el) => {
      el.remove();
    });

    // 3. Convert MathJax v3 <mjx-container> using annotation TeX or aria-label
    clone.querySelectorAll('mjx-container').forEach((mjx) => {
      const ann = mjx.querySelector('annotation[encoding="application/x-tex"]');
      const tex = (ann ? ann.textContent : mjx.getAttribute('aria-label') || '').trim();
      if (tex) {
        const isDisplay = mjx.getAttribute('display') === 'true';
        mjx.replaceWith(document.createTextNode(isDisplay ? `$$${tex}$$` : `$${tex}$`));
      }
    });

    // 4. Remove section title headers inside cloned input/output/note blocks
    clone.querySelectorAll('.section-title').forEach((el) => el.remove());

    // 5. Normalize relative Codeforces image & link URLs
    clone.querySelectorAll('img').forEach((img) => {
      const src = img.getAttribute('src') || '';
      if (src.startsWith('//')) {
        img.setAttribute('src', `https:${src}`);
      } else if (src.startsWith('/')) {
        img.setAttribute('src', `https://codeforces.com${src}`);
      }
    });
    clone.querySelectorAll('a').forEach((a) => {
      const href = a.getAttribute('href') || '';
      if (href.startsWith('/')) {
        a.setAttribute('href', `https://codeforces.com${href}`);
      }
    });

    return clone.innerHTML.trim();
  }

  function extractPreText(preEl) {
    if (!preEl) return '';
    const lineDivs = preEl.querySelectorAll('.test-example-line');
    if (lineDivs.length > 0) {
      return Array.from(lineDivs)
        .map((div) => div.textContent || '')
        .join('\n') + '\n';
    }
    const clone = preEl.cloneNode(true);
    clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    const text = clone.textContent || '';
    return text.endsWith('\n') ? text : `${text}\n`;
  }

  function extractProblemFromDom() {
    const ctx = parseProblemContext(window.location.href);
    if (!ctx) {
      return {
        ok: false,
        code: 'UNSUPPORTED_URL',
        error: 'Current page is not a public Codeforces problem URL (private groups/mashups are excluded).',
      };
    }

    if (document.querySelector('#challenge-form, .cf-browser-verification')) {
      return {
        ok: false,
        code: 'CLOUDFLARE_CHALLENGE',
        error: 'Cloudflare human verification is active on this tab. Please complete it first.',
      };
    }

    const root = document.querySelector('.problem-statement');
    if (!root) {
      return {
        ok: false,
        code: 'NO_STATEMENT',
        error: 'Problem statement element not found on this page.',
      };
    }

    const header = root.querySelector('.header');
    const title = (header?.querySelector('.title')?.textContent || ctx.problemId).trim();

    const extractLimit = (selector) => {
      const el = header?.querySelector(selector);
      if (!el) return null;
      const clone = el.cloneNode(true);
      clone.querySelectorAll('.property-title').forEach((t) => t.remove());
      return clone.textContent?.trim() || null;
    };

    const timeLimit = extractLimit('.time-limit');
    const memoryLimit = extractLimit('.memory-limit');
    const inputFormatLabel = extractLimit('.input-file');
    const outputFormatLabel = extractLimit('.output-file');

    // Direct statement paragraphs live between .header and .input-specification/.output-specification/.sample-tests/.note
    const statementParts = [];
    for (const child of Array.from(root.children)) {
      if (
        child.classList.contains('header') ||
        child.classList.contains('input-specification') ||
        child.classList.contains('output-specification') ||
        child.classList.contains('sample-tests') ||
        child.classList.contains('note')
      ) {
        continue;
      }
      statementParts.push(cleanSectionClone(child));
    }

    const inputSpecEl = root.querySelector('.input-specification');
    const outputSpecEl = root.querySelector('.output-specification');
    const noteEl = root.querySelector('.note');

    const samples = [];
    root.querySelectorAll('.sample-test').forEach((sampleBlock) => {
      const inputs = sampleBlock.querySelectorAll('.input pre');
      const outputs = sampleBlock.querySelectorAll('.output pre');
      const count = Math.max(inputs.length, outputs.length);
      for (let i = 0; i < count; i++) {
        samples.push({
          input: extractPreText(inputs[i]),
          output: extractPreText(outputs[i]),
        });
      }
    });

    return {
      ok: true,
      problemId: ctx.problemId,
      payload: {
        title,
        time_limit: timeLimit,
        memory_limit: memoryLimit,
        input_format_label: inputFormatLabel,
        output_format_label: outputFormatLabel,
        statement_html: statementParts.join('\n'),
        input_spec_html: inputSpecEl ? cleanSectionClone(inputSpecEl) : null,
        output_spec_html: outputSpecEl ? cleanSectionClone(outputSpecEl) : null,
        notes_html: noteEl ? cleanSectionClone(noteEl) : null,
        samples,
        source_url: ctx.sourceUrl,
        import_source: 'extension',
        is_restricted: false,
      },
    };
  }

  function injectSendButton() {
    const ctx = parseProblemContext(window.location.href);
    const titleEl = document.querySelector('.problem-statement .header .title');
    if (!ctx || !titleEl || document.getElementById('fc-send-btn')) return;

    const btn = document.createElement('button');
    btn.id = 'fc-send-btn';
    btn.type = 'button';
    btn.textContent = 'Send to ForceCode';
    btn.style.cssText =
      'margin-left:12px;padding:4px 10px;border-radius:6px;border:1px solid rgba(255,154,54,0.45);background:#101116;color:#ff9a36;font:600 11px Inter,sans-serif;cursor:pointer;vertical-align:middle;';

    btn.addEventListener('click', () => {
      const extracted = extractProblemFromDom();
      if (!extracted.ok) {
        btn.textContent = extracted.error;
        return;
      }
      btn.textContent = 'Importing...';
      btn.disabled = true;
      chrome.runtime.sendMessage(
        { type: 'SAVE_STATEMENT', problemId: extracted.problemId, payload: extracted.payload },
        (res) => {
          btn.disabled = false;
          if (chrome.runtime.lastError || !res?.ok) {
            btn.textContent = res?.error || 'Backend Offline';
            return;
          }
          btn.textContent = 'Imported to ForceCode ✓';
          btn.style.color = '#58b98a';
          btn.style.borderColor = 'rgba(88,185,138,0.45)';
        },
      );
    });

    titleEl.appendChild(btn);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'EXTRACT_PROBLEM') {
      sendResponse(extractProblemFromDom());
      return true;
    }
    return false;
  });

  injectSendButton();
})();
