/**
 * Pure-JS Markdown <-> HTML Converter, XSS Sanitizer & Document Statistics.
 * Zero external libraries — runs identically in browser and Node.js tests.
 */

const DANGEROUS_BLOCK_TAGS = [
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'form',
  'textarea',
  'title',
  'noscript'
];

const ALLOWED_TAGS = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'hr',
  'strong', 'b', 'em', 'i', 'del', 's', 'code', 'pre',
  'blockquote', 'ul', 'ol', 'li',
  'a', 'img',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'span', 'div'
]);

const ALLOWED_ATTRS = {
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title']),
  code: new Set(['class']),
  pre: new Set(['class']),
  th: new Set(['align']),
  td: new Set(['align'])
};

export function escapeHtmlText(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeHtmlEntities(str) {
  return String(str ?? '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

/**
 * Validate a URL for href/src safety, blocking javascript:, vbscript:, and data: protocols
 * including whitespace, control characters, and HTML entity obfuscation.
 */
export function isSafeUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return false;
  const decoded = decodeHtmlEntities(rawUrl).replace(/[\u0000-\u0020\u007f]+/g, '').trim();
  if (!decoded) return false;

  // Reject dangerous schemes
  if (/^(?:javascript|vbscript|data|file):/i.test(decoded)) {
    return false;
  }

  // Allow relative paths, hash anchors, mailto, http, https
  if (/^(?:https?:|mailto:|\/|\.\/|\.\.\/|#)/i.test(decoded)) {
    return true;
  }

  // Reject unknown schemes with a colon before first slash
  const firstColon = decoded.indexOf(':');
  const firstSlash = decoded.indexOf('/');
  if (firstColon !== -1 && (firstSlash === -1 || firstColon < firstSlash)) {
    return false;
  }

  return true;
}

/**
 * Strip dangerous XSS tags, event handlers, and unsafe URL schemes from HTML.
 */
export function sanitizeHtml(rawHtml) {
  let html = String(rawHtml ?? '');
  let strippedCount = 0;
  const warnings = [];

  // 1. Remove dangerous tags AND their inner contents
  for (const tag of DANGEROUS_BLOCK_TAGS) {
    const pairRegex = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}\\s*>`, 'gi');
    html = html.replace(pairRegex, () => {
      strippedCount++;
      warnings.push(`Stripped <${tag}> block`);
      return '';
    });
    const selfRegex = new RegExp(`<${tag}\\b[^>]*\\/?>`, 'gi');
    html = html.replace(selfRegex, () => {
      strippedCount++;
      warnings.push(`Stripped <${tag}> tag`);
      return '';
    });
  }

  // 2. Remove HTML comments (can conceal IE/parser quirks)
  html = html.replace(/<!--[\s\S]*?-->/g, '');

  // 3. Filter remaining tags and attributes against strict allowlist
  html = html.replace(/<\/?([a-zA-Z][a-zA-Z0-9-]*)(\s[^>]*)?>/g, (fullMatch, rawName, rawAttrs = '') => {
    const tagName = rawName.toLowerCase();
    const isClosing = fullMatch.startsWith('</');

    if (!ALLOWED_TAGS.has(tagName)) {
      strippedCount++;
      if (!isClosing) warnings.push(`Removed disallowed <${tagName}> tag`);
      return '';
    }

    if (isClosing) {
      return `</${tagName}>`;
    }

    const selfClose = /\/\s*>$/.test(fullMatch) || tagName === 'br' || tagName === 'hr' || tagName === 'img';
    const allowedSet = ALLOWED_ATTRS[tagName] || new Set();
    const cleanAttrs = [];
    let hasBlankTarget = false;
    let hasRel = false;

    const attrRegex = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let m;
    while ((m = attrRegex.exec(rawAttrs)) !== null) {
      const attrName = m[1].toLowerCase();
      const attrVal = m[2] ?? m[3] ?? m[4] ?? '';

      if (attrName.startsWith('on') || !allowedSet.has(attrName)) {
        strippedCount++;
        warnings.push(`Removed attribute "${attrName}" on <${tagName}>`);
        continue;
      }

      if (attrName === 'href' || attrName === 'src') {
        if (!isSafeUrl(attrVal)) {
          strippedCount++;
          warnings.push(`Blocked unsafe URL in ${attrName} on <${tagName}>`);
          continue;
        }
        cleanAttrs.push(`${attrName}="${escapeHtmlText(attrVal.trim())}"`);
      } else if (attrName === 'class') {
        const safeClasses = attrVal
          .split(/\s+/)
          .filter((c) => /^language-[a-z0-9_-]+$/i.test(c))
          .join(' ');
        if (safeClasses) {
          cleanAttrs.push(`class="${escapeHtmlText(safeClasses)}"`);
        }
      } else if (attrName === 'align') {
        const normalized = attrVal.toLowerCase();
        if (['left', 'center', 'right'].includes(normalized)) {
          cleanAttrs.push(`align="${normalized}"`);
        }
      } else if (attrName === 'target') {
        if (attrVal === '_blank') {
          hasBlankTarget = true;
          cleanAttrs.push('target="_blank"');
        }
      } else if (attrName === 'rel') {
        hasRel = true;
        cleanAttrs.push('rel="noopener noreferrer"');
      } else {
        cleanAttrs.push(`${attrName}="${escapeHtmlText(attrVal)}"`);
      }
    }

    if (tagName === 'a' && hasBlankTarget && !hasRel) {
      cleanAttrs.push('rel="noopener noreferrer"');
    }

    const attrStr = cleanAttrs.length ? ` ${cleanAttrs.join(' ')}` : '';
    return selfClose ? `<${tagName}${attrStr} />` : `<${tagName}${attrStr}>`;
  });

  return {
    html,
    strippedCount,
    warnings: Array.from(new Set(warnings))
  };
}

/**
 * Render inline Markdown syntax to safe HTML.
 */
function renderInlineMarkdown(text) {
  const tokens = [];
  const stash = (html) => {
    const key = `\u0000TOK${tokens.length}\u0000`;
    tokens.push(html);
    return key;
  };

  let s = String(text ?? '');

  // 1. Stash inline code spans first so formatting inside code is untouched
  s = s.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${escapeHtmlText(code)}</code>`));

  // 2. Stash Markdown images ![alt](url)
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, alt, url, title) => {
    if (!isSafeUrl(url)) {
      return stash(escapeHtmlText(alt));
    }
    const titleAttr = title ? ` title="${escapeHtmlText(title)}"` : '';
    return stash(`<img src="${escapeHtmlText(url)}" alt="${escapeHtmlText(alt)}"${titleAttr} />`);
  });

  // 3. Stash Markdown links [label](url)
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)/g, (_, label, url, title) => {
    const renderedLabel = renderInlineFormattingOnly(escapeHtmlText(label));
    if (!isSafeUrl(url)) {
      return stash(renderedLabel);
    }
    const titleAttr = title ? ` title="${escapeHtmlText(title)}"` : '';
    return stash(`<a href="${escapeHtmlText(url)}"${titleAttr}>${renderedLabel}</a>`);
  });

  // 4. Escape raw HTML angle brackets in plain text so Markdown text cannot inject raw tags
  //    Note: raw HTML tags in Markdown are escaped unless sanitized pass handles them.
  s = escapeHtmlText(s);

  // 5. Bold, italic, strikethrough
  s = renderInlineFormattingOnly(s);

  // 6. Restore stashed inline tokens
  s = s.replace(/\u0000TOK(\d+)\u0000/g, (_, idx) => tokens[Number(idx)] ?? '');

  return s;
}

function renderInlineFormattingOnly(escaped) {
  let s = escaped;
  s = s.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  s = s.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^_\w])_([^_\n]+)_(?![_\w])/g, '$1<em>$2</em>');
  return s;
}

function isTableSeparator(line) {
  return /^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$/.test(line);
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map((cell) => cell.trim());
}

function parseTableAlignments(sepLine) {
  return splitTableRow(sepLine).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    if (left) return 'left';
    return null;
  });
}

/**
 * Convert Markdown to clean, XSS-safe HTML.
 */
export function markdownToHtml(markdown, { sanitize = true } = {}) {
  const src = String(markdown ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!src.trim()) {
    return { html: '', strippedCount: 0, warnings: [] };
  }

  const lines = src.split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block ``` or ~~~
    const fenceMatch = line.match(/^(\s*)(`{3,}|~{3,})([A-Za-z0-9_-]*)\s*$/);
    if (fenceMatch) {
      const fenceChar = fenceMatch[2][0];
      const fenceLen = fenceMatch[2].length;
      const lang = fenceMatch[3].trim().toLowerCase();
      const codeLines = [];
      i++;
      while (i < lines.length) {
        const closeMatch = lines[i].match(new RegExp(`^\\s*${fenceChar}{${fenceLen},}\\s*$`));
        if (closeMatch) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }
      const classAttr = lang ? ` class="language-${escapeHtmlText(lang)}"` : '';
      blocks.push(`<pre><code${classAttr}>${escapeHtmlText(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Heading # .. ######
    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      blocks.push(`<h${level}>${renderInlineMarkdown(headingMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // Horizontal rule
    if (/^\s*(?:[-*_]\s*){3,}$/.test(line)) {
      blocks.push('<hr />');
      i++;
      continue;
    }

    // GFM Table
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(line);
      const alignments = parseTableAlignments(lines[i + 1]);
      i += 2;
      const bodyRows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        bodyRows.push(splitTableRow(lines[i]));
        i++;
      }

      const thead =
        '<thead><tr>' +
        headers
          .map((h, idx) => {
            const align = alignments[idx] ? ` align="${alignments[idx]}"` : '';
            return `<th${align}>${renderInlineMarkdown(h)}</th>`;
          })
          .join('') +
        '</tr></thead>';

      const tbody =
        '<tbody>' +
        bodyRows
          .map(
            (row) =>
              '<tr>' +
              headers
                .map((_, idx) => {
                  const align = alignments[idx] ? ` align="${alignments[idx]}"` : '';
                  return `<td${align}>${renderInlineMarkdown(row[idx] ?? '')}</td>`;
                })
                .join('') +
              '</tr>'
          )
          .join('') +
        '</tbody>';

      blocks.push(`<table>\n${thead}\n${tbody}\n</table>`);
      continue;
    }

    // Blockquote
    if (/^\s*>\s?/.test(line)) {
      const quoteLines = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i++;
      }
      const inner = markdownToHtml(quoteLines.join('\n'), { sanitize: false }).html;
      blocks.push(`<blockquote>\n${inner}\n</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(`<li>${renderInlineMarkdown(lines[i].replace(/^\s*[-*+]\s+/, ''))}</li>`);
        i++;
      }
      blocks.push(`<ul>\n${items.join('\n')}\n</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInlineMarkdown(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
        i++;
      }
      blocks.push(`<ol>\n${items.join('\n')}\n</ol>`);
      continue;
    }

    // Raw dangerous HTML line detection when user pastes HTML inside Markdown
    if (/^\s*<(?:script|style|iframe|object|embed|svg|form)\b/i.test(line)) {
      const htmlChunk = [line];
      i++;
      while (i < lines.length && lines[i].trim()) {
        htmlChunk.push(lines[i]);
        i++;
      }
      if (sanitize) {
        const cleaned = sanitizeHtml(htmlChunk.join('\n'));
        if (cleaned.html.trim()) blocks.push(cleaned.html.trim());
      } else {
        blocks.push(htmlChunk.join('\n'));
      }
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^(#{1,6})\s+/.test(lines[i]) &&
      !/^(\s*)(`{3,}|~{3,})/.test(lines[i]) &&
      !/^\s*>\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*(?:[-*_]\s*){3,}$/.test(lines[i])
    ) {
      paraLines.push(lines[i]);
      i++;
    }
    blocks.push(`<p>${renderInlineMarkdown(paraLines.join('\n')).replace(/\n/g, '<br />')}</p>`);
  }

  const rawHtml = blocks.join('\n');
  if (sanitize) {
    return sanitizeHtml(rawHtml);
  }
  return { html: rawHtml, strippedCount: 0, warnings: [] };
}

/**
 * Convert HTML (sanitized first by default) back to clean Markdown.
 */
export function htmlToMarkdown(rawHtml, { sanitize = true } = {}) {
  const input = String(rawHtml ?? '');
  if (!input.trim()) {
    return { markdown: '', sanitizedHtml: '', strippedCount: 0, warnings: [] };
  }

  const cleaned = sanitize
    ? sanitizeHtml(input)
    : { html: input, strippedCount: 0, warnings: [] };

  let md = cleaned.html;

  // Fenced code blocks <pre><code class="language-x">...</code></pre>
  const codeStash = [];
  md = md.replace(
    /<pre\b[^>]*>\s*<code(?:\s+class="language-([a-z0-9_-]+)")?[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi,
    (_, lang = '', body) => {
      const idx = codeStash.length;
      codeStash.push(`\n\`\`\`${lang}\n${decodeHtmlEntities(body).replace(/\n$/, '')}\n\`\`\`\n\n`);
      return `\u0000CODEBLK${idx}\u0000`;
    }
  );

  // Tables
  md = md.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, inner) => {
    const rows = [];
    const trRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
    let trMatch;
    while ((trMatch = trRegex.exec(inner)) !== null) {
      const cells = [];
      const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
      let cm;
      while ((cm = cellRegex.exec(trMatch[1])) !== null) {
        cells.push(convertInlineHtml(cm[2]).replace(/\n+/g, ' ').trim());
      }
      if (cells.length) rows.push(cells);
    }
    if (!rows.length) return '';
    const colCount = Math.max(...rows.map((r) => r.length));
    const padRow = (r) =>
      `| ${Array.from({ length: colCount }, (_, idx) => r[idx] || '').join(' | ')} |`;
    const sep = `| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`;
    const out = [padRow(rows[0]), sep, ...rows.slice(1).map(padRow)].join('\n');
    return `\n${out}\n\n`;
  });

  // Headings
  for (let level = 1; level <= 6; level++) {
    const re = new RegExp(`<h${level}\\b[^>]*>([\\s\\S]*?)<\\/h${level}>`, 'gi');
    md = md.replace(re, (_, body) => `\n${'#'.repeat(level)} ${convertInlineHtml(body).trim()}\n\n`);
  }

  // Blockquotes
  md = md.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, body) => {
    const innerText = htmlToMarkdown(body, { sanitize: false }).markdown;
    const quoted = innerText
      .split('\n')
      .map((line) => (line.trim() ? `> ${line}` : '>'))
      .join('\n');
    return `\n${quoted}\n\n`;
  });

  // Ordered lists
  md = md.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, body) => {
    let idx = 1;
    const items = [];
    body.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (__, item) => {
      items.push(`${idx++}. ${convertInlineHtml(item).trim()}`);
      return '';
    });
    return `\n${items.join('\n')}\n\n`;
  });

  // Unordered lists
  md = md.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, body) => {
    const items = [];
    body.replace(/<li\b[^>]*>([\s\S]*?)<\/li>/gi, (__, item) => {
      items.push(`- ${convertInlineHtml(item).trim()}`);
      return '';
    });
    return `\n${items.join('\n')}\n\n`;
  });

  // Horizontal rules
  md = md.replace(/<hr\s*\/?>/gi, '\n---\n\n');

  // Paragraphs & divs
  md = md.replace(/<(?:p|div)\b[^>]*>([\s\S]*?)<\/(?:p|div)>/gi, (_, body) => `\n${convertInlineHtml(body).trim()}\n\n`);

  // Remaining inline HTML
  md = convertInlineHtml(md);

  // Restore fenced code blocks
  md = md.replace(/\u0000CODEBLK(\d+)\u0000/g, (_, idx) => codeStash[Number(idx)] ?? '');

  // Normalize blank lines
  md = md
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    markdown: md,
    sanitizedHtml: cleaned.html,
    strippedCount: cleaned.strippedCount,
    warnings: cleaned.warnings
  };
}

function convertInlineHtml(fragment) {
  let s = String(fragment ?? '');
  s = s.replace(/<br\s*\/?>/gi, '  \n');
  s = s.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, code) => `\`${decodeHtmlEntities(code)}\``);
  s = s.replace(/<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, (_, inner) => `**${convertInlineHtml(inner)}**`);
  s = s.replace(/<(?:em|i)\b[^>]*>([\s\S]*?)<\/(?:em|i)>/gi, (_, inner) => `*${convertInlineHtml(inner)}*`);
  s = s.replace(/<(?:del|s)\b[^>]*>([\s\S]*?)<\/(?:del|s)>/gi, (_, inner) => `~~${convertInlineHtml(inner)}~~`);
  s = s.replace(/<img\b([^>]*)\/?>/gi, (_, attrs) => {
    const srcMatch = attrs.match(/\bsrc="([^"]*)"/i);
    const altMatch = attrs.match(/\balt="([^"]*)"/i);
    const src = srcMatch ? srcMatch[1] : '';
    const alt = altMatch ? decodeHtmlEntities(altMatch[1]) : '';
    if (!isSafeUrl(src)) return alt;
    return `![${alt}](${src})`;
  });
  s = s.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, inner) => {
    const hrefMatch = attrs.match(/\bhref="([^"]*)"/i);
    const label = convertInlineHtml(inner).trim();
    const href = hrefMatch ? hrefMatch[1] : '';
    if (!href || !isSafeUrl(href)) return label;
    return `[${label}](${href})`;
  });
  // Strip any leftover tags
  s = s.replace(/<\/?[a-zA-Z][^>]*>/g, '');
  return decodeHtmlEntities(s);
}

/**
 * Compute word count, character counts, line count, and reading time (~200 WPM).
 */
export function getDocumentStats(text) {
  const raw = String(text ?? '');
  const trimmed = raw.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const characters = raw.length;
  const charactersNoSpaces = raw.replace(/\s+/g, '').length;
  const lines = raw.length === 0 ? 0 : raw.replace(/\r\n/g, '\n').split('\n').length;
  const readingTimeMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  const readingTimeLabel =
    words === 0 ? '0 min' : words < 200 ? '< 1 min read' : `${readingTimeMinutes} min read`;

  return {
    words,
    characters,
    charactersNoSpaces,
    lines,
    readingTimeMinutes,
    readingTimeLabel
  };
}
