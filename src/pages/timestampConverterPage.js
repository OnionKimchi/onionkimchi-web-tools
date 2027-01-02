import {
  MAJOR_TIMEZONES,
  parseTimestampInput,
  convertAcrossTimezones,
  buildEpochFromDateTime
} from '../tools/timestampConverter.js';
import { initCommonPage, copyText, escapeHtml } from '../ui.js';

initCommonPage();

const tsInput = document.getElementById('ts-input');
const tsStatus = document.getElementById('ts-status');
const tsStats = document.getElementById('ts-stats');
const tsTzBody = document.getElementById('ts-tz-body');

const buildDateEl = document.getElementById('build-date');
const buildTimeEl = document.getElementById('build-time');
const buildMsEl = document.getElementById('build-ms');
const buildTzEl = document.getElementById('build-tz');
const buildStatus = document.getElementById('build-status');
const buildResultSec = document.getElementById('build-result-sec');
const buildResultMs = document.getElementById('build-result-ms');
const buildResultIso = document.getElementById('build-result-iso');

let lastParsed = null;

// Populate timezone dropdown for epoch builder
buildTzEl.innerHTML = MAJOR_TIMEZONES.map(
  (tz) => `<option value="${escapeHtml(tz)}">${escapeHtml(tz)}</option>`
).join('');

function setTsStatus(msg, variant = 'info') {
  tsStatus.textContent = msg;
  tsStatus.className = `status-box status-box--${variant}`;
}

function setBuildStatus(msg, variant = 'info') {
  buildStatus.textContent = msg;
  buildStatus.className = `status-box status-box--${variant}`;
}

function formatLabel(detectedFormat) {
  const labels = {
    'unix-seconds': 'Unix Seconds (10-digit)',
    'unix-milliseconds': 'Unix Milliseconds (13-digit)',
    'unix-microseconds': 'Unix Microseconds',
    'unix-nanoseconds': 'Unix Nanoseconds',
    'iso-8601': 'ISO 8601',
    'date-string': 'Date String',
    now: 'Current Time'
  };
  return labels[detectedFormat] || detectedFormat;
}

function runConvert() {
  const res = parseTimestampInput(tsInput.value);
  if (!res.ok) {
    lastParsed = null;
    setTsStatus(res.error, 'danger');
    tsStats.innerHTML = '';
    tsTzBody.innerHTML = '';
    return;
  }

  lastParsed = res;
  setTsStatus(
    `Detected ${formatLabel(res.detectedFormat)} — ${res.isoUtc} (${res.relativeDelta}).`,
    'success'
  );

  const cards = [
    { label: 'Detected Format', value: formatLabel(res.detectedFormat) },
    { label: 'Unix Seconds', value: String(res.epochSeconds) },
    { label: 'Unix Milliseconds', value: String(res.epochMilliseconds) },
    { label: 'Relative Delta', value: res.relativeDelta }
  ];

  tsStats.innerHTML = cards
    .map(
      ({ label, value }) => `
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(label)}</div>
        <div class="stat-value" style="font-size: 1rem;">${escapeHtml(value)}</div>
      </div>
    `
    )
    .join('');

  const zones = convertAcrossTimezones(res.epochMilliseconds, MAJOR_TIMEZONES);
  tsTzBody.innerHTML = zones
    .map(
      (z) => `
      <tr>
        <td><strong>${escapeHtml(z.timeZone)}</strong></td>
        <td><code>${escapeHtml(z.offset)}</code></td>
        <td>${escapeHtml(z.weekday)} <code>${escapeHtml(z.formatted)}</code></td>
        <td><code>${escapeHtml(z.isoLocal)}</code></td>
        <td>
          <button type="button" class="btn btn--sm" data-copy-tz="${escapeHtml(z.isoLocal)}">Copy</button>
        </td>
      </tr>
    `
    )
    .join('');

  tsTzBody.querySelectorAll('[data-copy-tz]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.getAttribute('data-copy-tz')));
  });
}

function runBuildEpoch() {
  const dateVal = buildDateEl.value;
  const timeVal = buildTimeEl.value || '00:00:00';
  if (!dateVal) {
    setBuildStatus('Select a valid date first.', 'danger');
    return;
  }

  const [year, month, day] = dateVal.split('-').map(Number);
  const timeParts = timeVal.split(':').map(Number);
  const hour = timeParts[0] || 0;
  const minute = timeParts[1] || 0;
  const second = timeParts[2] || 0;
  const millisecond = Number(buildMsEl.value) || 0;

  const res = buildEpochFromDateTime({
    year,
    month,
    day,
    hour,
    minute,
    second,
    millisecond,
    timeZone: buildTzEl.value
  });

  if (!res.ok) {
    setBuildStatus(res.error, 'danger');
    buildResultSec.value = '';
    buildResultMs.value = '';
    buildResultIso.value = '';
    return;
  }

  buildResultSec.value = String(res.epochSeconds);
  buildResultMs.value = String(res.epochMilliseconds);
  buildResultIso.value = res.isoUtc;
  setBuildStatus(`Built epoch for ${res.timeZone} → ${res.isoUtc}`, 'success');
}

document.getElementById('btn-ts-convert')?.addEventListener('click', runConvert);
document.getElementById('btn-ts-now')?.addEventListener('click', () => {
  tsInput.value = String(Math.floor(Date.now() / 1000));
  runConvert();
});
document.getElementById('btn-ts-now-ms')?.addEventListener('click', () => {
  tsInput.value = String(Date.now());
  runConvert();
});
document.getElementById('btn-ts-copy-sec')?.addEventListener('click', () => {
  copyText(lastParsed ? String(lastParsed.epochSeconds) : '');
});
document.getElementById('btn-ts-copy-ms')?.addEventListener('click', () => {
  copyText(lastParsed ? String(lastParsed.epochMilliseconds) : '');
});
document.getElementById('btn-ts-copy-iso')?.addEventListener('click', () => {
  copyText(lastParsed ? lastParsed.isoUtc : '');
});

document.querySelectorAll('[data-ts-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    tsInput.value = btn.getAttribute('data-ts-preset');
    runConvert();
  });
});

document.getElementById('btn-build-epoch')?.addEventListener('click', runBuildEpoch);
document.getElementById('btn-build-inspect')?.addEventListener('click', () => {
  if (!buildResultMs.value) runBuildEpoch();
  if (buildResultMs.value) {
    tsInput.value = buildResultMs.value;
    runConvert();
  }
});

tsInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') runConvert();
});

// Initialize with current epoch and default builder date
const now = new Date();
tsInput.value = String(Math.floor(now.getTime() / 1000));
runConvert();

const yyyy = now.getUTCFullYear();
const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
const dd = String(now.getUTCDate()).padStart(2, '0');
const hh = String(now.getUTCHours()).padStart(2, '0');
const min = String(now.getUTCMinutes()).padStart(2, '0');
buildDateEl.value = `${yyyy}-${mm}-${dd}`;
buildTimeEl.value = `${hh}:${min}:00`;
buildMsEl.value = '0';
runBuildEpoch();
