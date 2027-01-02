import { diffLines, formatUnifiedDiff } from '../tools/textDiff.js';
import { initCommonPage, copyText, downloadText, showToast, escapeHtml } from '../ui.js';

initCommonPage();

const leftInput = document.getElementById('diff-left');
const rightInput = document.getElementById('diff-right');
const ignoreWsCheck = document.getElementById('diff-ignore-ws');
const ignoreCaseCheck = document.getElementById('diff-ignore-case');
const statusEl = document.getElementById('diff-status');
const statsEl = document.getElementById('diff-stats');
const visualOutput = document.getElementById('diff-visual');
const unifiedOutput = document.getElementById('diff-unified');
const viewButtons = document.querySelectorAll('[data-diff-view]');

let activeView = 'side-by-side';
let lastUnified = '';

const SAMPLE_LEFT = `server {
  listen 80;
  server_name tools.example.com;
  gzip on;
  client_max_body_size 10m;
  location / {
    proxy_pass http://127.0.0.1:3000;
  }
}`;

const SAMPLE_RIGHT = `server {
  listen 443 ssl http2;
  server_name tools.onionkimchilabs.com;
  gzip on;
  brotli on;
  client_max_body_size 10m;
  location / {
    root /var/www/dist;
    try_files $uri $uri/ =404;
  }
}`;

function setStatus(message, variant = 'info') {
  statusEl.textContent = message;
  statusEl.className = `status-box status-box--${variant}`;
}

function renderStats(stats) {
  const items = [
    { label: 'Added Lines', value: `+${stats.added}` },
    { label: 'Removed Lines', value: `-${stats.removed}` },
    { label: 'Unchanged', value: stats.unchanged },
    { label: 'Original Lines', value: stats.totalLeft },
    { label: 'Modified Lines', value: stats.totalRight }
  ];
  statsEl.innerHTML = items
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

function renderSideBySide(rows) {
  if (!rows.length) {
    return '<div class="diff-empty">Both inputs are empty.</div>';
  }
  const leftRows = [];
  const rightRows = [];

  for (const row of rows) {
    const l = row.left;
    const r = row.right;
    const lClass = l ? (l.type === 'removed' ? 'diff-line--del' : 'diff-line--ctx') : 'diff-line--empty';
    const rClass = r ? (r.type === 'added' ? 'diff-line--add' : 'diff-line--ctx') : 'diff-line--empty';
    const lSign = l ? (l.type === 'removed' ? '-' : ' ') : ' ';
    const rSign = r ? (r.type === 'added' ? '+' : ' ') : ' ';

    leftRows.push(
      `<div class="diff-line ${lClass}"><span class="diff-ln">${l ? l.lineNumber : ''}</span><span class="diff-sign">${lSign}</span><span class="diff-code">${l ? escapeHtml(l.text) : ''}</span></div>`
    );
    rightRows.push(
      `<div class="diff-line ${rClass}"><span class="diff-ln">${r ? r.lineNumber : ''}</span><span class="diff-sign">${rSign}</span><span class="diff-code">${r ? escapeHtml(r.text) : ''}</span></div>`
    );
  }

  return `
    <div class="diff-side-by-side">
      <div class="diff-pane">
        <div class="diff-pane-header">Original</div>
        ${leftRows.join('')}
      </div>
      <div class="diff-pane">
        <div class="diff-pane-header">Modified</div>
        ${rightRows.join('')}
      </div>
    </div>
  `;
}

function renderInline(ops) {
  if (!ops.length) {
    return '<div class="diff-empty">Both inputs are empty.</div>';
  }
  return `<div class="diff-inline">${ops
    .map((op) => {
      const cls =
        op.type === 'added'
          ? 'diff-line--add'
          : op.type === 'removed'
            ? 'diff-line--del'
            : 'diff-line--ctx';
      const sign = op.type === 'added' ? '+' : op.type === 'removed' ? '-' : ' ';
      const lNum = op.leftLineNumber ?? '';
      const rNum = op.rightLineNumber ?? '';
      return `<div class="diff-line ${cls}"><span class="diff-ln">${lNum}</span><span class="diff-ln">${rNum}</span><span class="diff-sign">${sign}</span><span class="diff-code">${escapeHtml(
        op.line
      )}</span></div>`;
    })
    .join('')}</div>`;
}

function runDiff() {
  const result = diffLines(leftInput.value, rightInput.value, {
    ignoreWhitespace: ignoreWsCheck.checked,
    ignoreCase: ignoreCaseCheck.checked
  });

  renderStats(result.stats);
  lastUnified = formatUnifiedDiff(result, {
    leftLabel: 'a/original.txt',
    rightLabel: 'b/modified.txt',
    contextLines: 3
  });

  if (result.stats.identical) {
    setStatus('Texts are identical under the current comparison options (0 differences).', 'success');
  } else {
    setStatus(
      `Found ${result.stats.added} added and ${result.stats.removed} removed line(s) (${result.stats.unchanged} unchanged).`,
      'warning'
    );
  }

  if (activeView === 'unified') {
    visualOutput.hidden = true;
    unifiedOutput.hidden = false;
    unifiedOutput.textContent = lastUnified || '(No differences — unified diff is empty.)';
  } else {
    visualOutput.hidden = false;
    unifiedOutput.hidden = true;
    visualOutput.innerHTML =
      activeView === 'side-by-side' ? renderSideBySide(result.sideBySide) : renderInline(result.ops);
  }
}

viewButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    activeView = btn.getAttribute('data-diff-view');
    viewButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
    runDiff();
  });
});

document.getElementById('btn-diff-compare')?.addEventListener('click', runDiff);
document.getElementById('btn-diff-swap')?.addEventListener('click', () => {
  const tmp = leftInput.value;
  leftInput.value = rightInput.value;
  rightInput.value = tmp;
  runDiff();
});
document.getElementById('btn-diff-sample')?.addEventListener('click', () => {
  leftInput.value = SAMPLE_LEFT;
  rightInput.value = SAMPLE_RIGHT;
  runDiff();
});
document.getElementById('btn-diff-clear')?.addEventListener('click', () => {
  leftInput.value = '';
  rightInput.value = '';
  runDiff();
});
document.getElementById('btn-diff-copy-unified')?.addEventListener('click', () => {
  if (!lastUnified) {
    showToast('No differences to copy as unified diff.', 'info');
    return;
  }
  copyText(lastUnified);
});
document.getElementById('btn-diff-download')?.addEventListener('click', () => {
  if (!lastUnified) {
    showToast('No differences to download.', 'info');
    return;
  }
  downloadText(lastUnified, 'changes.diff', 'text/x-diff;charset=utf-8');
});

ignoreWsCheck.addEventListener('change', runDiff);
ignoreCaseCheck.addEventListener('change', runDiff);

// Initialize with sample
leftInput.value = SAMPLE_LEFT;
rightInput.value = SAMPLE_RIGHT;
runDiff();
