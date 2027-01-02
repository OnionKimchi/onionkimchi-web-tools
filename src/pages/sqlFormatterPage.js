import { formatSql, minifySql, lintSql } from '../tools/sqlFormatter.js';
import { initCommonPage, copyText, downloadText, showToast, escapeHtml } from '../ui.js';

initCommonPage();

const sqlInput = document.getElementById('sql-input');
const sqlOutput = document.getElementById('sql-output');
const keywordCaseSelect = document.getElementById('sql-keyword-case');
const indentSelect = document.getElementById('sql-indent');
const statusEl = document.getElementById('sql-status');
const statsEl = document.getElementById('sql-stats');
const lintBody = document.getElementById('sql-lint-body');

const SAMPLE_SAFE_SQL = `select u.id, u.email, count(o.id) as order_count, sum(o.total_cents) as gross_cents from users u inner join orders o on o.user_id = u.id where u.status = 'active' and o.created_at >= '2026-01-01' group by u.id, u.email having count(o.id) > 0 order by gross_cents desc limit 25;`;

const SAMPLE_RISKY_SQL = `SELECT * FROM customers WHERE email = '` + `' + userEmail;
UPDATE invoices SET status = 'paid';
DELETE FROM audit_logs;
TRUNCATE TABLE staging_events;
DROP TABLE legacy_sessions;`;

function setStatus(msg, variant = 'info') {
  statusEl.textContent = msg;
  statusEl.className = `status-box status-box--${variant}`;
}

function renderStats(statementCount, lintSummary, formattedText) {
  const lines = formattedText ? formattedText.split('\n').length : 0;
  const items = [
    { label: 'Statements', value: statementCount },
    { label: 'Output Lines', value: lines },
    { label: 'High-Risk Alerts', value: lintSummary.high },
    { label: 'Warnings', value: lintSummary.medium }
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

function renderLintTable(lintResult) {
  if (!lintResult.findings.length) {
    lintBody.innerHTML =
      '<tr><td colspan="4"><span class="badge badge--success">PASS</span> No destructive statements or injection patterns detected.</td></tr>';
    return;
  }

  lintBody.innerHTML = lintResult.findings
    .map((f) => {
      const sevClass = f.severity === 'high' ? 'badge badge--danger' : 'badge badge--warning';
      return `
        <tr>
          <td><code>${escapeHtml(f.rule)}</code></td>
          <td><span class="${sevClass}">${escapeHtml(f.severity.toUpperCase())}</span></td>
          <td>#${escapeHtml(String(f.statementIndex))}</td>
          <td>
            <div>${escapeHtml(f.message)}</div>
            <div style="color: var(--text-soft); font-size: 0.84rem; margin-top: 3px;">${escapeHtml(
              f.recommendation
            )}</div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function runFormatAndLint() {
  const fmt = formatSql(sqlInput.value, {
    keywordCase: keywordCaseSelect.value,
    indent: indentSelect.value
  });
  const lint = lintSql(sqlInput.value);

  if (!fmt.ok) {
    sqlOutput.value = '';
    setStatus(fmt.error, 'danger');
    renderStats(0, lint.summary, '');
    renderLintTable(lint);
    return;
  }

  sqlOutput.value = fmt.formatted;
  renderStats(fmt.statementCount, lint.summary, fmt.formatted);
  renderLintTable(lint);

  if (lint.summary.high > 0) {
    setStatus(
      `Formatted ${fmt.statementCount} statement(s) — ${lint.summary.high} high-risk safety alert(s) found!`,
      'danger'
    );
  } else if (lint.summary.medium > 0) {
    setStatus(
      `Formatted ${fmt.statementCount} statement(s) — ${lint.summary.medium} warning(s) found.`,
      'warning'
    );
  } else {
    setStatus(`Formatted ${fmt.statementCount} SQL statement(s) cleanly with 0 safety warnings.`, 'success');
  }
}

function runMinify() {
  const min = minifySql(sqlInput.value);
  const lint = lintSql(sqlInput.value);
  if (!min.ok) {
    setStatus(min.error, 'danger');
    return;
  }
  sqlOutput.value = min.output;
  renderLintTable(lint);
  setStatus('Minified SQL to a compact single line.', 'success');
}

document.getElementById('btn-sql-format')?.addEventListener('click', runFormatAndLint);
document.getElementById('btn-sql-minify')?.addEventListener('click', runMinify);
document.getElementById('btn-sql-sample-safe')?.addEventListener('click', () => {
  sqlInput.value = SAMPLE_SAFE_SQL;
  runFormatAndLint();
});
document.getElementById('btn-sql-sample-risky')?.addEventListener('click', () => {
  sqlInput.value = SAMPLE_RISKY_SQL;
  runFormatAndLint();
});
document.getElementById('btn-sql-copy')?.addEventListener('click', () => copyText(sqlOutput.value));
document.getElementById('btn-sql-download')?.addEventListener('click', () => {
  if (!sqlOutput.value) {
    showToast('No formatted SQL to download.', 'info');
    return;
  }
  downloadText(sqlOutput.value, 'formatted.sql', 'application/sql;charset=utf-8');
});

keywordCaseSelect.addEventListener('change', runFormatAndLint);
indentSelect.addEventListener('change', runFormatAndLint);

// Initialize with clean sample
sqlInput.value = SAMPLE_SAFE_SQL;
runFormatAndLint();
