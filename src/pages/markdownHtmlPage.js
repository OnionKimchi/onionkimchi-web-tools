import {
  markdownToHtml,
  htmlToMarkdown,
  sanitizeHtml,
  getDocumentStats
} from '../tools/markdownHtml.js';
import { initCommonPage, copyText, downloadText, showToast, escapeHtml } from '../ui.js';

initCommonPage();

// Tabs
const tabBtns = document.querySelectorAll('[data-tab-target]');
const tabPanels = document.querySelectorAll('.tab-panel');

tabBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = btn.getAttribute('data-tab-target');
    tabBtns.forEach((b) => b.classList.toggle('is-active', b === btn));
    tabPanels.forEach((p) => {
      p.hidden = p.id !== target;
    });
  });
});

// Markdown -> HTML elements
const mdInput = document.getElementById('md-input');
const mdSanitizeCheck = document.getElementById('md-sanitize');
const mdStatus = document.getElementById('md-status');
const mdStats = document.getElementById('md-stats');
const mdPreview = document.getElementById('md-preview');
const htmlOutput = document.getElementById('html-output');

// HTML -> Markdown elements
const rawHtmlInput = document.getElementById('raw-html-input');
const html2mdStatus = document.getElementById('html2md-status');
const html2mdStats = document.getElementById('html2md-stats');
const mdOutput = document.getElementById('md-output');
const sanitizedHtmlOutput = document.getElementById('sanitized-html-output');

const SAMPLE_MD = `# Release Notes v2.4

Client-side utilities run **entirely in your browser** with *zero* server uploads.

## Highlights

- Added \`markdownToHtml()\` with built-in XSS sanitization
- Blocked unsafe links like [blocked payload](javascript:alert(1))
- Preserved clean links such as [OnionKimchi Labs](https://tools.onionkimchilabs.com)

> Tip: Verify zero network payloads in DevTools while converting private docs.

| Metric | Value | Status |
| --- | :---: | ---: |
| Dependencies | 0 | Pass |
| Processing | Local | Safe |

\`\`\`js
const result = markdownToHtml('# Hello **World**');
console.log(result.html);
\`\`\``;

const SAMPLE_XSS_MD = `# Security Sanitizer Test

Normal **bold** text and a [safe link](https://example.com).

Malicious link: [click me](javascript:alert('xss'))

<script>alert('should be stripped')</script>
<img src="x" onerror="alert('xss')" />`;

const SAMPLE_HTML = `<h1>API Migration Guide</h1>
<p>Upgrade to <strong>v2 endpoints</strong> before <em>December 31</em>.</p>
<script>alert("xss removed")</script>
<ul>
  <li>Replace <code>/v1/users</code> with <code>/v2/users</code></li>
  <li>Read the <a href="https://tools.onionkimchilabs.com" onclick="steal()">documentation</a></li>
</ul>
<blockquote><p>Always test migrations in staging first.</p></blockquote>`;

function renderStats(container, text) {
  const s = getDocumentStats(text);
  const items = [
    { label: 'Words', value: s.words },
    { label: 'Characters', value: s.characters },
    { label: 'Lines', value: s.lines },
    { label: 'Reading Time', value: s.readingTimeLabel }
  ];
  container.innerHTML = items
    .map(
      ({ label, value }) => `
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(label)}</div>
        <div class="stat-value">${escapeHtml(String(value))}</div>
      </div>
    `
    )
    .join('');
}

function runMarkdownToHtml() {
  const sanitize = mdSanitizeCheck.checked;
  const res = markdownToHtml(mdInput.value, { sanitize });
  htmlOutput.value = res.html;
  // Always sanitize what is injected into the live preview pane
  const safeForPreview = sanitize ? res.html : sanitizeHtml(res.html).html;
  mdPreview.innerHTML = safeForPreview || '<p style="color: var(--text-soft);">Preview will appear here.</p>';
  renderStats(mdStats, mdInput.value);

  if (res.strippedCount > 0) {
    mdStatus.textContent = `Rendered HTML — sanitizer stripped ${res.strippedCount} unsafe tag/attribute/URL item(s).`;
    mdStatus.className = 'status-box status-box--warning';
  } else {
    mdStatus.textContent = 'Converted Markdown to clean, safe HTML.';
    mdStatus.className = 'status-box status-box--success';
  }
}

function runHtmlToMarkdown() {
  const res = htmlToMarkdown(rawHtmlInput.value, { sanitize: true });
  mdOutput.value = res.markdown;
  sanitizedHtmlOutput.value = res.sanitizedHtml;
  renderStats(html2mdStats, res.markdown);

  if (res.strippedCount > 0) {
    html2mdStatus.textContent = `Converted HTML → Markdown and stripped ${res.strippedCount} unsafe XSS item(s).`;
    html2mdStatus.className = 'status-box status-box--warning';
  } else {
    html2mdStatus.textContent = 'Converted HTML to clean Markdown.';
    html2mdStatus.className = 'status-box status-box--success';
  }
}

function runSanitizeOnly() {
  const res = sanitizeHtml(rawHtmlInput.value);
  sanitizedHtmlOutput.value = res.html;
  renderStats(html2mdStats, res.html);
  html2mdStatus.textContent =
    res.strippedCount > 0
      ? `Sanitized HTML — removed ${res.strippedCount} unsafe item(s): ${res.warnings.slice(0, 3).join('; ')}`
      : 'HTML is already clean (0 unsafe tags or attributes stripped).';
  html2mdStatus.className = `status-box status-box--${res.strippedCount > 0 ? 'warning' : 'success'}`;
}

document.getElementById('btn-md-convert')?.addEventListener('click', runMarkdownToHtml);
document.getElementById('btn-md-sample')?.addEventListener('click', () => {
  mdInput.value = SAMPLE_MD;
  runMarkdownToHtml();
});
document.getElementById('btn-md-xss-sample')?.addEventListener('click', () => {
  mdInput.value = SAMPLE_XSS_MD;
  mdSanitizeCheck.checked = true;
  runMarkdownToHtml();
});
document.getElementById('btn-md-copy-html')?.addEventListener('click', () => copyText(htmlOutput.value));
document.getElementById('btn-md-download-html')?.addEventListener('click', () => {
  if (!htmlOutput.value) {
    showToast('No HTML output to download.', 'info');
    return;
  }
  downloadText(htmlOutput.value, 'converted.html', 'text/html;charset=utf-8');
});

mdInput.addEventListener('input', runMarkdownToHtml);
mdSanitizeCheck.addEventListener('change', runMarkdownToHtml);

document.getElementById('btn-html2md-convert')?.addEventListener('click', runHtmlToMarkdown);
document.getElementById('btn-html-sanitize-only')?.addEventListener('click', runSanitizeOnly);
document.getElementById('btn-html2md-sample')?.addEventListener('click', () => {
  rawHtmlInput.value = SAMPLE_HTML;
  runHtmlToMarkdown();
});
document.getElementById('btn-html2md-copy')?.addEventListener('click', () => copyText(mdOutput.value));
document.getElementById('btn-html2md-download')?.addEventListener('click', () => {
  if (!mdOutput.value) {
    showToast('No Markdown output to download.', 'info');
    return;
  }
  downloadText(mdOutput.value, 'converted.md', 'text/markdown;charset=utf-8');
});

// Initialize with samples
mdInput.value = SAMPLE_MD;
runMarkdownToHtml();
rawHtmlInput.value = SAMPLE_HTML;
runHtmlToMarkdown();
