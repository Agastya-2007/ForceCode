import DOMPurify from 'dompurify';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { useMemo } from 'react';

const ALLOWED_TAGS = [
  'p',
  'div',
  'span',
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'sub',
  'sup',
  'br',
  'ul',
  'ol',
  'li',
  'pre',
  'code',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'img',
  'a',
  'blockquote',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'center',
];

const ALLOWED_ATTR = [
  'href',
  'src',
  'alt',
  'title',
  'class',
  'colspan',
  'rowspan',
  'loading',
  'referrerpolicy',
];

const MATH_TOKEN_RE =
  /(\$\$\$[\s\S]+?\$\$\$|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?!\s)([^$\n]+?)(?<!\s)\$)/g;

function normalizeResourceUrl(raw: string, isImage: boolean): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) {
    return `https:${trimmed}`;
  }
  if (trimmed.startsWith('/')) {
    return `https://codeforces.com${trimmed}`;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || (!isImage && parsed.protocol === 'http:')) {
      return parsed.toString();
    }
    if (isImage && parsed.protocol === 'http:' && parsed.hostname.endsWith('codeforces.com')) {
      parsed.protocol = 'https:';
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sanitizeRawStatementHtml(rawHtml: string): string {
  const clean = DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button', 'svg', 'math'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover', 'onfocus'],
    ALLOW_DATA_ATTR: false,
  });

  if (typeof document === 'undefined') return clean;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = clean;

  wrapper.querySelectorAll('a').forEach((anchor) => {
    const href = anchor.getAttribute('href') ?? '';
    const safeUrl = normalizeResourceUrl(href, false);
    if (!safeUrl) {
      anchor.removeAttribute('href');
    } else {
      anchor.setAttribute('href', safeUrl);
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noreferrer noopener');
    }
  });

  wrapper.querySelectorAll('img').forEach((img) => {
    const src = img.getAttribute('src') ?? '';
    const safeSrc = normalizeResourceUrl(src, true);
    if (!safeSrc) {
      img.remove();
    } else {
      img.setAttribute('src', safeSrc);
      img.setAttribute('loading', 'lazy');
      img.setAttribute('referrerpolicy', 'no-referrer');
    }
  });

  return wrapper.innerHTML;
}

function renderKatexExpression(expr: string, displayMode: boolean): string {
  return katex.renderToString(expr.trim(), {
    displayMode,
    throwOnError: false,
    strict: 'ignore',
    trust: false,
    maxSize: 10,
    maxExpand: 1000,
  });
}

/**
 * Two-stage safe rendering pipeline:
 * 1. DOMPurify sanitizes imported HTML and enforces safe https links/images.
 * 2. Text nodes outside <pre>/<code> are parsed for LaTeX math and rendered with
 *    KaTeX (`trust: false`, disabling unsafe commands).
 */
export function renderSafeStatementHtml(rawHtml: string): string {
  const sanitized = sanitizeRawStatementHtml(rawHtml);
  if (typeof document === 'undefined' || !sanitized) return sanitized;

  const container = document.createElement('div');
  container.innerHTML = sanitized;

  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let current = walker.nextNode();
  while (current) {
    const parentTag = current.parentElement?.tagName.toLowerCase();
    if (parentTag !== 'pre' && parentTag !== 'code') {
      textNodes.push(current as Text);
    }
    current = walker.nextNode();
  }

  for (const node of textNodes) {
    const text = node.nodeValue ?? '';
    MATH_TOKEN_RE.lastIndex = 0;
    if (!MATH_TOKEN_RE.test(text)) continue;

    MATH_TOKEN_RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let match: RegExpExecArray | null;

    while ((match = MATH_TOKEN_RE.exec(text)) !== null) {
      if (match.index > lastIdx) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
      }

      const token = match[0];
      let expr = token;
      let displayMode = false;

      if (token.startsWith('$$$') && token.endsWith('$$$')) {
        expr = token.slice(3, -3);
        const trimmedParent = (node.parentElement?.textContent ?? '').trim();
        displayMode = trimmedParent === token.trim() && expr.includes('\\');
      } else if (token.startsWith('$$') && token.endsWith('$$')) {
        expr = token.slice(2, -2);
        displayMode = true;
      } else if (token.startsWith('\\[') && token.endsWith('\\]')) {
        expr = token.slice(2, -2);
        displayMode = true;
      } else if (token.startsWith('\\(') && token.endsWith('\\)')) {
        expr = token.slice(2, -2);
        displayMode = false;
      } else if (token.startsWith('$') && token.endsWith('$')) {
        expr = token.slice(1, -1);
        displayMode = false;
      }

      const mathSpan = document.createElement('span');
      mathSpan.innerHTML = renderKatexExpression(expr, displayMode);
      frag.appendChild(mathSpan);

      lastIdx = match.index + token.length;
    }

    if (lastIdx < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx)));
    }

    node.parentNode?.replaceChild(frag, node);
  }

  return container.innerHTML;
}

interface StatementRendererProps {
  html: string;
  className?: string;
}

export function StatementRenderer({ html, className = '' }: StatementRendererProps) {
  const renderedHtml = useMemo(() => renderSafeStatementHtml(html), [html]);

  return (
    <div
      className={`fc-statement ${className}`}
      // Safe: sanitized by DOMPurify allowlist + rendered via KaTeX with trust: false
      dangerouslySetInnerHTML={{ __html: renderedHtml }}
    />
  );
}
