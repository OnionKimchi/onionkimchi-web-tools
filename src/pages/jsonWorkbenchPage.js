import { formatJson, minifyJson, validateJson, diffJson } from '../tools/jsonWorkbench.js';
import { initCommonPage, copyText, downloadText, showToast, escapeHtml } from '../ui.js';

initCommonPage();

// Tab switching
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

// Formatter / Validator / Minifier
const jsonInput = document.getElementById('json-input');
const jsonOutput = document.getElementById('json-output');
const indentSelect = document.getElementById('json-indent');
const sortKeysCheck = document.getElementById('json-sort-keys');
const fmtStatus = document.getElementById('json-status');
const fmtStats = document.getElementById('json-stats');

const SAMPLE_JSON = JSON.stringify(
  {
    service: 'onionkimchi-billing',
    version: '2.4.1',
    enabled: true,
    regions: ['ap-northeast-2', 'us-east-1'],
    limits: { requestsPerMinute: 1200, burst: 200 }
  },
  null,
  2
);

function setFmtStatus(msg, variant = 'info') {
  fmtStatus.textContent = msg;
  fmtStatus.className = `status-box status-box--${variant}`;
}

function renderStats(items = []) {
  if (!items.length) {
    fmtStats.innerHTML = '';
    return;
  }
  fmtStats.innerHTML = items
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

function doFormat() {
  const res = formatJson(jsonInput.value, {
    indent: indentSelect.value,
    sortKeys: sortKeysCheck.checked
  });
  if (!res.ok) {
    const loc = res.error.line ? ` (Line ${res.error.line}, Col ${res.error.column})` : '';
    setFmtStatus(`Invalid JSON${loc}: ${res.error.message}`, 'danger');
    jsonOutput.value = res.error.snippet ? `Near: ${res.error.snippet}` : '';
    renderStats([]);
    return;
  }
  jsonOutput.value = res.output;
  setFmtStatus('Valid JSON formatted successfully.', 'success');
  renderStats([
    { label: 'Root Type', value: res.stats.rootType },
    { label: 'Lines', value: res.stats.lines },
    { label: 'Input Size', value: `${res.stats.originalBytes} B` },
    { label: 'Output Size', value: `${res.stats.outputBytes} B` }
  ]);
}

function doMinify() {
  const res = minifyJson(jsonInput.value);
  if (!res.ok) {
    const loc = res.error.line ? ` (Line ${res.error.line}, Col ${res.error.column})` : '';
    setFmtStatus(`Invalid JSON${loc}: ${res.error.message}`, 'danger');
    renderStats([]);
    return;
  }
  jsonOutput.value = res.output;
  setFmtStatus(
    `Minified JSON — saved ${res.stats.savedBytes} B (${res.stats.savedPercent}% smaller).`,
    'success'
  );
  renderStats([
    { label: 'Original', value: `${res.stats.originalBytes} B` },
    { label: 'Minified', value: `${res.stats.outputBytes} B` },
    { label: 'Saved', value: `${res.stats.savedBytes} B` },
    { label: 'Reduction', value: `${res.stats.savedPercent}%` }
  ]);
}

function doValidate() {
  const res = validateJson(jsonInput.value);
  if (res.valid) {
    setFmtStatus('Valid JSON syntax! No errors found.', 'success');
  } else {
    const loc = res.error.line ? ` (Line ${res.error.line}, Col ${res.error.column})` : '';
    setFmtStatus(`Syntax Error${loc}: ${res.error.message}`, 'danger');
  }
}

document.getElementById('btn-format')?.addEventListener('click', doFormat);
document.getElementById('btn-minify')?.addEventListener('click', doMinify);
document.getElementById('btn-validate')?.addEventListener('click', doValidate);
document.getElementById('btn-json-sample')?.addEventListener('click', () => {
  jsonInput.value = SAMPLE_JSON;
  doFormat();
});
document.getElementById('btn-json-copy')?.addEventListener('click', () => copyText(jsonOutput.value));
document.getElementById('btn-json-download')?.addEventListener('click', () => {
  if (!jsonOutput.value) {
    showToast('No formatted output to download.', 'info');
    return;
  }
  downloadText(jsonOutput.value, 'formatted.json', 'application/json;charset=utf-8');
});

// Diff Viewer
const leftEl = document.getElementById('diff-left');
const rightEl = document.getElementById('diff-right');
const diffStatus = document.getElementById('diff-status');
const diffBody = document.getElementById('diff-table-body');

const SAMPLE_DIFF_LEFT = JSON.stringify(
  {
    app: 'tools-hub',
    plan: 'free',
    features: { darkMode: true, ads: false, maxUploadMb: 10 },
    tags: ['privacy', 'static']
  },
  null,
  2
);

const SAMPLE_DIFF_RIGHT = JSON.stringify(
  {
    app: 'tools-hub',
    plan: 'pro',
    features: { darkMode: true, ads: true, customDomain: true },
    tags: ['privacy', 'static', 'cloudflare']
  },
  null,
  2
);

function formatVal(val) {
  if (val === undefined) return '—';
  return JSON.stringify(val);
}

function badgeClass(type) {
  if (type === 'added') return 'badge badge--success';
  if (type === 'removed') return 'badge badge--danger';
  return 'badge badge--warning';
}

function runDiff() {
  const res = diffJson(leftEl.value, rightEl.value);
  if (!res.ok) {
    const loc = res.error.line ? ` (Line ${res.error.line}, Col ${res.error.column})` : '';
    diffStatus.textContent = `Invalid ${res.side.toUpperCase()} JSON${loc}: ${res.error.message}`;
    diffStatus.className = 'status-box status-box--danger';
    diffBody.innerHTML = '';
    return;
  }

  if (res.summary.identical) {
    diffStatus.textContent = 'Both JSON documents are semantically identical (0 differences).';
    diffStatus.className = 'status-box status-box--success';
    diffBody.innerHTML = '<tr><td colspan="4">No differences detected.</td></tr>';
    return;
  }

  diffStatus.textContent = `Found ${res.summary.total} difference(s): ${res.summary.added} added, ${res.summary.removed} removed, ${res.summary.changed} changed, ${res.summary.type_changed} type changed.`;
  diffStatus.className = 'status-box status-box--warning';

  diffBody.innerHTML = res.diffs
    .map(
      (d) => `
      <tr>
        <td><code>${escapeHtml(d.path)}</code></td>
        <td><span class="${badgeClass(d.type)}">${escapeHtml(d.type)}</span></td>
        <td><code>${escapeHtml(formatVal(d.before))}</code></td>
        <td><code>${escapeHtml(formatVal(d.after))}</code></td>
      </tr>
    `
    )
    .join('');
}

document.getElementById('btn-run-diff')?.addEventListener('click', runDiff);
document.getElementById('btn-diff-sample')?.addEventListener('click', () => {
  leftEl.value = SAMPLE_DIFF_LEFT;
  rightEl.value = SAMPLE_DIFF_RIGHT;
  runDiff();
});

// Initialize with samples
jsonInput.value = SAMPLE_JSON;
doFormat();
leftEl.value = SAMPLE_DIFF_LEFT;
rightEl.value = SAMPLE_DIFF_RIGHT;
runDiff();
