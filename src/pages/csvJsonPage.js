import { csvToJson, jsonToCsv, sanitizeCsvText } from '../tools/csvJson.js';
import { initCommonPage, copyText, downloadText, showToast, escapeHtml } from '../ui.js';

initCommonPage();

const inputEl = document.getElementById('csv-input');
const outputEl = document.getElementById('csv-output');
const modeEl = document.getElementById('csv-mode');
const delimEl = document.getElementById('csv-delimiter');
const bomEl = document.getElementById('csv-bom');
const sanitizeEl = document.getElementById('csv-sanitize');
const allowNegEl = document.getElementById('csv-allow-neg');
const hasHeaderEl = document.getElementById('csv-has-header');
const fileInput = document.getElementById('csv-file');
const statusEl = document.getElementById('csv-status');
const auditPanel = document.getElementById('csv-audit-panel');
const auditBody = document.getElementById('csv-audit-body');

const SAMPLE_CSV = `name,email,department,note
"Kim, Minji",minji@example.com,Finance,"=HYPERLINK(""http://evil.example"",""Click"")"
Alex Rivera,alex@example.com,Operations,"+cmd|' /C calc'!A0"
Sora Park,sora@example.com,Engineering,"Multi-line
comment with ""quotes"""
Liam Chen,liam@example.com,Support,@SUM(1+1)*cmd`;

const SAMPLE_JSON = JSON.stringify(
  [
    { name: 'Kim, Minji', email: 'minji@example.com', bonus: '=1+1', balance: -250 },
    { name: 'Alex Rivera', email: 'alex@example.com', bonus: '+2+3', balance: 1200 },
    { name: 'Sora Park', email: 'sora@example.com', bonus: 'Standard', balance: 850 }
  ],
  null,
  2
);

function setStatus(message, variant = 'info') {
  statusEl.textContent = message;
  statusEl.className = `status-box status-box--${variant}`;
}

function renderAudit(sanitizedCells = []) {
  if (!sanitizedCells.length) {
    auditPanel.hidden = true;
    auditBody.innerHTML = '';
    return;
  }
  auditPanel.hidden = false;
  auditBody.innerHTML = sanitizedCells
    .slice(0, 50)
    .map(
      (cell) => `
      <tr>
        <td>Row ${cell.row}</td>
        <td><code>${escapeHtml(cell.column)}</code></td>
        <td><code>${escapeHtml(cell.original)}</code></td>
        <td><code>${escapeHtml(cell.sanitized)}</code></td>
      </tr>
    `
    )
    .join('');
}

function runConversion() {
  const mode = modeEl.value;
  const raw = inputEl.value;
  const delim = delimEl.value === 'tab' ? '\t' : delimEl.value;
  const includeBom = bomEl.checked;
  const sanitizeFormulas = sanitizeEl.checked;
  const allowPlainNumbers = allowNegEl.checked;
  const hasHeader = hasHeaderEl.checked;

  if (!raw.trim()) {
    setStatus('Paste CSV or JSON data (or load a sample) to convert.', 'info');
    outputEl.value = '';
    renderAudit([]);
    return;
  }

  try {
    if (mode === 'csv-to-json') {
      const res = csvToJson(raw, {
        delimiter: delim,
        hasHeader,
        sanitizeFormulas,
        allowPlainNumbers
      });
      outputEl.value = res.json;
      const delimLabel = res.delimiter === '\t' ? 'TAB' : `"${res.delimiter}"`;
      setStatus(
        `Converted ${res.rowCount} row(s) (${res.headers.length} columns) using delimiter ${delimLabel}. Sanitized ${res.sanitizedCount} formula cell(s).`,
        'success'
      );
      renderAudit(res.sanitizedCells);
    } else if (mode === 'json-to-csv') {
      const outDelim = delim === 'auto' ? ',' : delim;
      const res = jsonToCsv(raw, {
        delimiter: outDelim,
        includeBom,
        sanitizeFormulas,
        allowPlainNumbers
      });
      outputEl.value = res.csv;
      setStatus(
        `Exported ${res.rowCount} row(s) to RFC 4180 CSV${includeBom ? ' with UTF-8 BOM' : ''}. Neutralized ${res.sanitizedCount} dangerous formula cell(s).`,
        res.sanitizedCount > 0 ? 'warning' : 'success'
      );
      renderAudit(res.sanitizedCells);
    } else {
      const outDelim = delim === 'auto' ? null : delim;
      const res = sanitizeCsvText(raw, {
        delimiter: delim,
        outputDelimiter: outDelim,
        includeBom,
        allowPlainNumbers
      });
      outputEl.value = res.csv;
      setStatus(
        `Sanitized ${res.rowCount} CSV row(s). Neutralized ${res.sanitizedCount} formula-injection cell(s)${includeBom ? ' + added UTF-8 BOM' : ''}.`,
        res.sanitizedCount > 0 ? 'warning' : 'success'
      );
      renderAudit(res.sanitizedCells);
    }
  } catch (err) {
    setStatus(`Conversion error: ${err.message}`, 'danger');
    outputEl.value = '';
    renderAudit([]);
  }
}

document.getElementById('btn-convert')?.addEventListener('click', runConversion);
document.getElementById('btn-sample')?.addEventListener('click', () => {
  inputEl.value = modeEl.value === 'json-to-csv' ? SAMPLE_JSON : SAMPLE_CSV;
  runConversion();
});
document.getElementById('btn-clear')?.addEventListener('click', () => {
  inputEl.value = '';
  outputEl.value = '';
  renderAudit([]);
  setStatus('Cleared input and output.', 'info');
});
document.getElementById('btn-copy')?.addEventListener('click', () => copyText(outputEl.value));
document.getElementById('btn-download')?.addEventListener('click', () => {
  if (!outputEl.value) {
    showToast('Convert data before downloading.', 'info');
    return;
  }
  const isJson = modeEl.value === 'csv-to-json';
  downloadText(
    outputEl.value,
    isJson ? 'converted.json' : 'sanitized-export.csv',
    isJson ? 'application/json;charset=utf-8' : 'text/csv;charset=utf-8'
  );
  showToast('Downloaded locally.', 'success');
});

fileInput?.addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  inputEl.value = text;
  if (file.name.toLowerCase().endsWith('.json')) {
    modeEl.value = 'json-to-csv';
  } else {
    modeEl.value = 'csv-to-json';
  }
  runConversion();
  showToast(`Loaded "${file.name}" locally.`, 'success');
});

inputEl.value = SAMPLE_CSV;
runConversion();
