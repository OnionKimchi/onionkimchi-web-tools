import {
  CRON_PRESETS,
  COMMON_TIMEZONES,
  explainCron,
  getNextCronRuns
} from '../tools/cronExplainer.js';
import { initCommonPage, copyText, escapeHtml } from '../ui.js';

initCommonPage();

const exprInput = document.getElementById('cron-expression');
const tzSelect = document.getElementById('cron-timezone');
const presetsWrap = document.getElementById('cron-presets');
const summaryBox = document.getElementById('cron-summary');
const fieldsBody = document.getElementById('cron-fields-body');
const runsBody = document.getElementById('cron-runs-body');

// Populate timezone options including user's browser timezone
const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const tzList = Array.from(new Set([browserTz, ...COMMON_TIMEZONES].filter(Boolean)));
tzSelect.innerHTML = tzList
  .map((tz) => `<option value="${escapeHtml(tz)}">${escapeHtml(tz)}</option>`)
  .join('');
tzSelect.value = browserTz && tzList.includes(browserTz) ? browserTz : 'UTC';

// Populate preset buttons
presetsWrap.innerHTML = CRON_PRESETS.map(
  (p) =>
    `<button type="button" class="btn btn--sm" data-cron="${escapeHtml(p.expression)}">${escapeHtml(
      p.label
    )} (<code>${escapeHtml(p.expression)}</code>)</button>`
).join('');

presetsWrap.querySelectorAll('button[data-cron]').forEach((btn) => {
  btn.addEventListener('click', () => {
    exprInput.value = btn.getAttribute('data-cron');
    evaluateCron();
  });
});

function evaluateCron() {
  const expr = exprInput.value;
  const timeZone = tzSelect.value || 'UTC';

  try {
    const info = explainCron(expr);
    summaryBox.textContent = info.summary;
    summaryBox.className = 'status-box status-box--success';

    fieldsBody.innerHTML = info.fields
      .map(
        (f) => `
        <tr>
          <td><strong>${escapeHtml(f.name)}</strong></td>
          <td><code>${escapeHtml(f.raw)}</code></td>
          <td>${escapeHtml(f.description)}</td>
        </tr>
      `
      )
      .join('');

    const runs = getNextCronRuns(expr, { count: 10, timeZone, startDate: new Date() });
    if (runs.length === 0) {
      runsBody.innerHTML =
        '<tr><td colspan="3">No scheduled runs found within the next 4 years (check date validity like Feb 30).</td></tr>';
      return;
    }

    runsBody.innerHTML = runs
      .map(
        (run, idx) => `
        <tr>
          <td>#${idx + 1}</td>
          <td><strong>${escapeHtml(run.localFormatted)}</strong></td>
          <td><code>${escapeHtml(run.iso)}</code></td>
        </tr>
      `
      )
      .join('');
  } catch (err) {
    summaryBox.textContent = `Cron Error: ${err.message}`;
    summaryBox.className = 'status-box status-box--danger';
    fieldsBody.innerHTML = '';
    runsBody.innerHTML = '';
  }
}

document.getElementById('btn-cron-eval')?.addEventListener('click', evaluateCron);
document.getElementById('btn-cron-copy')?.addEventListener('click', () => copyText(exprInput.value));
exprInput?.addEventListener('input', evaluateCron);
tzSelect?.addEventListener('change', evaluateCron);

exprInput.value = '30 8 * * 1-5';
evaluateCron();
