import {
  decodeJwt,
  base64Encode,
  base64Decode,
  urlEncode,
  urlDecode,
  hashText
} from '../tools/jwtCrypto.js';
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

// 1. JWT Decoder
const jwtInput = document.getElementById('jwt-input');
const jwtStatus = document.getElementById('jwt-status');
const jwtHeaderOut = document.getElementById('jwt-header');
const jwtPayloadOut = document.getElementById('jwt-payload');
const jwtClaimsBody = document.getElementById('jwt-claims-body');

function buildSampleJwt() {
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64Encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }), { urlSafe: true });
  const payload = base64Encode(
    JSON.stringify({
      sub: 'user_okl_1024',
      name: 'Minji Kim',
      role: 'admin',
      iss: 'https://auth.onionkimchilabs.com',
      iat: nowSec - 300,
      exp: nowSec + 3600
    }),
    { urlSafe: true }
  );
  return `${header}.${payload}.demoSignatureOnlyNotVerified`;
}

function runJwtDecode() {
  try {
    const res = decodeJwt(jwtInput.value);
    const variant =
      res.status === 'VALID'
        ? 'success'
        : res.status === 'EXPIRED'
          ? 'danger'
          : 'warning';
    const warnSuffix = res.warnings.length ? ` Warning: ${res.warnings.join(' ')}` : '';
    jwtStatus.textContent = `Status: ${res.status} — ${res.relativeExpiry} (alg: ${res.algorithm}).${warnSuffix}`;
    jwtStatus.className = `status-box status-box--${variant}`;

    jwtHeaderOut.textContent = JSON.stringify(res.header, null, 2);
    jwtPayloadOut.textContent = JSON.stringify(res.payload, null, 2);

    const claimRows = [
      ['Algorithm (alg)', res.algorithm],
      ['Token Type (typ)', res.tokenType],
      ['Issued At (iat)', res.issuedAt || '—'],
      ['Not Before (nbf)', res.notBefore || '—'],
      ['Expires At (exp)', res.expiresAt || '—'],
      ['Issuer (iss)', res.claims.iss || '—'],
      ['Subject (sub)', res.claims.sub || '—'],
      ['Audience (aud)', res.claims.aud ? JSON.stringify(res.claims.aud) : '—']
    ];
    jwtClaimsBody.innerHTML = claimRows
      .map(([k, v]) => `<tr><td><strong>${escapeHtml(k)}</strong></td><td><code>${escapeHtml(String(v))}</code></td></tr>`)
      .join('');
  } catch (err) {
    jwtStatus.textContent = `JWT Error: ${err.message}`;
    jwtStatus.className = 'status-box status-box--danger';
    jwtHeaderOut.textContent = '';
    jwtPayloadOut.textContent = '';
    jwtClaimsBody.innerHTML = '';
  }
}

document.getElementById('btn-jwt-decode')?.addEventListener('click', runJwtDecode);
document.getElementById('btn-jwt-sample')?.addEventListener('click', () => {
  jwtInput.value = buildSampleJwt();
  runJwtDecode();
});
document.getElementById('btn-jwt-copy-payload')?.addEventListener('click', () =>
  copyText(jwtPayloadOut.textContent)
);

// 2. Base64 & URL Codec
const codecInput = document.getElementById('codec-input');
const codecOutput = document.getElementById('codec-output');
const codecStatus = document.getElementById('codec-status');
const codecUrlSafe = document.getElementById('codec-urlsafe');

function runCodec(action) {
  try {
    const val = codecInput.value;
    let out = '';
    if (action === 'b64-enc') out = base64Encode(val, { urlSafe: codecUrlSafe.checked });
    else if (action === 'b64-dec') out = base64Decode(val);
    else if (action === 'url-enc') out = urlEncode(val, { mode: 'component' });
    else if (action === 'url-dec') out = urlDecode(val, { mode: 'component' });

    codecOutput.value = out;
    codecStatus.textContent = 'Operation completed locally in your browser.';
    codecStatus.className = 'status-box status-box--success';
  } catch (err) {
    codecOutput.value = '';
    codecStatus.textContent = `Codec Error: ${err.message}`;
    codecStatus.className = 'status-box status-box--danger';
  }
}

document.getElementById('btn-b64-enc')?.addEventListener('click', () => runCodec('b64-enc'));
document.getElementById('btn-b64-dec')?.addEventListener('click', () => runCodec('b64-dec'));
document.getElementById('btn-url-enc')?.addEventListener('click', () => runCodec('url-enc'));
document.getElementById('btn-url-dec')?.addEventListener('click', () => runCodec('url-dec'));
document.getElementById('btn-codec-copy')?.addEventListener('click', () => copyText(codecOutput.value));

// 3. SHA-256 / SHA-384 / SHA-512 Hash
const hashInput = document.getElementById('hash-input');
const hashAlg = document.getElementById('hash-alg');
const hashHex = document.getElementById('hash-hex');
const hashB64 = document.getElementById('hash-b64');

async function runHash() {
  try {
    const res = await hashText(hashInput.value, hashAlg.value);
    hashHex.value = res.hex;
    hashB64.value = res.base64;
  } catch (err) {
    hashHex.value = `Error: ${err.message}`;
    hashB64.value = '';
  }
}

document.getElementById('btn-hash-run')?.addEventListener('click', runHash);
hashInput?.addEventListener('input', runHash);
hashAlg?.addEventListener('change', runHash);
document.getElementById('btn-hash-copy-hex')?.addEventListener('click', () => copyText(hashHex.value));
document.getElementById('btn-hash-copy-b64')?.addEventListener('click', () => copyText(hashB64.value));

// Initial defaults
jwtInput.value = buildSampleJwt();
runJwtDecode();
codecInput.value = 'Hello OnionKimchi Labs! 안녕하세요? key=value&safe=true';
runCodec('b64-enc');
hashInput.value = 'zero-server-privacy';
runHash();
