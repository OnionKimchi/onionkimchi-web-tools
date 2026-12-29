import { testRegex, generateUuids, generatePasswords } from '../tools/regexUuid.js';
import { initCommonPage, copyText, escapeHtml } from '../ui.js';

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

// 1. Live Regex Tester
const patternInput = document.getElementById('rx-pattern');
const flagsInput = document.getElementById('rx-flags');
const testTextInput = document.getElementById('rx-text');
const rxStatus = document.getElementById('rx-status');
const rxHighlight = document.getElementById('rx-highlight');
const rxFlagsList = document.getElementById('rx-flags-explain');
const rxMatchesBody = document.getElementById('rx-matches-body');

function runRegex() {
  const res = testRegex(patternInput.value, flagsInput.value, testTextInput.value);

  rxFlagsList.innerHTML = res.flagDetails.descriptions.length
    ? res.flagDetails.descriptions
        .map(
          (f) =>
            `<span class="trust-chip"><code>${escapeHtml(f.flag)}</code> ${escapeHtml(
              f.name
            )}: ${escapeHtml(f.description)}</span>`
        )
        .join('')
    : '<span class="trust-chip">No flags active (first match only, case-sensitive)</span>';

  if (!res.valid) {
    rxStatus.textContent = `Regex Error: ${res.error}`;
    rxStatus.className = 'status-box status-box--danger';
    rxHighlight.innerHTML = res.highlightedHtml;
    rxMatchesBody.innerHTML = '';
    return;
  }

  rxStatus.textContent = `Found ${res.matchCount} match(es)${
    res.truncated ? ' (display capped at 1000 matches)' : ''
  }.`;
  rxStatus.className = `status-box ${res.matchCount > 0 ? 'status-box--success' : ''}`;
  rxHighlight.innerHTML = res.highlightedHtml;

  if (res.matches.length === 0) {
    rxMatchesBody.innerHTML = '<tr><td colspan="4">No matches found.</td></tr>';
    return;
  }

  rxMatchesBody.innerHTML = res.matches
    .slice(0, 100)
    .map(
      (m, idx) => `
      <tr>
        <td>#${idx + 1}</td>
        <td><code>${m.index}..${m.end}</code></td>
        <td><code>${escapeHtml(m.match)}</code></td>
        <td><code>${escapeHtml(
          m.namedGroups
            ? JSON.stringify(m.namedGroups)
            : m.groups.length
              ? JSON.stringify(m.groups)
              : '—'
        )}</code></td>
      </tr>
    `
    )
    .join('');
}

[patternInput, flagsInput, testTextInput].forEach((el) => el?.addEventListener('input', runRegex));

// 2. Bulk UUID v4 Generator
const uuidCount = document.getElementById('uuid-count');
const uuidUpper = document.getElementById('uuid-upper');
const uuidHyphens = document.getElementById('uuid-hyphens');
const uuidFormat = document.getElementById('uuid-format');
const uuidOutput = document.getElementById('uuid-output');

function runUuids() {
  try {
    const list = generateUuids({
      count: Number(uuidCount.value) || 5,
      uppercase: uuidUpper.checked,
      hyphens: uuidHyphens.checked,
      format: uuidFormat.value
    });
    uuidOutput.value = list.join('\n');
  } catch (err) {
    uuidOutput.value = `Error: ${err.message}`;
  }
}

document.getElementById('btn-uuid-gen')?.addEventListener('click', runUuids);
document.getElementById('btn-uuid-copy')?.addEventListener('click', () => copyText(uuidOutput.value));

// 3. Bulk Secure Password Generator
const pwCount = document.getElementById('pw-count');
const pwLength = document.getElementById('pw-length');
const pwUpper = document.getElementById('pw-upper');
const pwLower = document.getElementById('pw-lower');
const pwNums = document.getElementById('pw-nums');
const pwSyms = document.getElementById('pw-syms');
const pwNoAmbig = document.getElementById('pw-no-ambig');
const pwStatus = document.getElementById('pw-status');
const pwOutput = document.getElementById('pw-output');

function runPasswords() {
  try {
    const res = generatePasswords({
      count: Number(pwCount.value) || 5,
      length: Number(pwLength.value) || 20,
      uppercase: pwUpper.checked,
      lowercase: pwLower.checked,
      numbers: pwNums.checked,
      symbols: pwSyms.checked,
      excludeAmbiguous: pwNoAmbig.checked
    });
    pwOutput.value = res.passwords.join('\n');
    const variant =
      res.strength === 'Very Strong' || res.strength === 'Strong'
        ? 'success'
        : res.strength === 'Fair'
          ? 'warning'
          : 'danger';
    pwStatus.textContent = `Strength: ${res.strength} (~${res.entropyBits} bits of entropy from ${res.charsetSize} characters, generated via crypto.getRandomValues).`;
    pwStatus.className = `status-box status-box--${variant}`;
  } catch (err) {
    pwStatus.textContent = `Password Error: ${err.message}`;
    pwStatus.className = 'status-box status-box--danger';
    pwOutput.value = '';
  }
}

document.getElementById('btn-pw-gen')?.addEventListener('click', runPasswords);
document.getElementById('btn-pw-copy')?.addEventListener('click', () => copyText(pwOutput.value));

// Defaults
patternInput.value = '(?<user>[a-zA-Z0-9._%+-]+)@(?<domain>[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,})';
flagsInput.value = 'gi';
testTextInput.value =
  'Contact engineering@onionkimchilabs.com or billing_support@example.org for invoices.\nInvalid: user@localhost';
runRegex();
runUuids();
runPasswords();
