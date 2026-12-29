import test from 'node:test';
import assert from 'node:assert/strict';
import {
  base64Encode,
  base64Decode,
  urlEncode,
  urlDecode,
  decodeJwt,
  hashText
} from '../src/tools/jwtCrypto.js';

function makeToken(header, payload, sig = 'sig123') {
  const h = base64Encode(JSON.stringify(header), { urlSafe: true });
  const p = base64Encode(JSON.stringify(payload), { urlSafe: true });
  return `${h}.${p}.${sig}`;
}

test('base64Encode and base64Decode support UTF-8 Korean, Emoji, and Base64URL', () => {
  const sample = 'OnionKimchi Labs 김치 🚀 +/=';
  const standard = base64Encode(sample);
  assert.equal(base64Decode(standard), sample);

  const urlSafe = base64Encode(sample, { urlSafe: true });
  assert.ok(!urlSafe.includes('+') && !urlSafe.includes('/') && !urlSafe.includes('='));
  assert.equal(base64Decode(urlSafe), sample);

  assert.throws(() => base64Decode('!!!not-base64!!!'), /Invalid Base64/i);
});

test('urlEncode and urlDecode round-trip query components', () => {
  const raw = 'hello world & name=김민지?a=1/2';
  const encoded = urlEncode(raw);
  assert.ok(!encoded.includes(' ') && !encoded.includes('&'));
  assert.equal(urlDecode(encoded), raw);
});

test('decodeJwt inspects valid, expired, not-yet-valid, and Bearer-prefixed tokens', () => {
  const nowMs = Date.UTC(2026, 0, 10, 12, 0, 0);
  const nowSec = Math.floor(nowMs / 1000);

  const validToken = makeToken({ alg: 'RS256', typ: 'JWT' }, { sub: 'u1', iat: nowSec - 60, exp: nowSec + 3600 });
  const validRes = decodeJwt(`Bearer ${validToken}`, { nowMs });
  assert.equal(validRes.status, 'VALID');
  assert.equal(validRes.algorithm, 'RS256');
  assert.equal(validRes.claims.sub, 'u1');
  assert.equal(validRes.expiresInSeconds, 3600);

  const expiredToken = makeToken({ alg: 'HS256', typ: 'JWT' }, { sub: 'u2', exp: nowSec - 120 });
  const expiredRes = decodeJwt(expiredToken, { nowMs });
  assert.equal(expiredRes.status, 'EXPIRED');
  assert.match(expiredRes.relativeExpiry, /Expired 2m ago/);

  const futureToken = makeToken({ alg: 'HS256', typ: 'JWT' }, { nbf: nowSec + 600, exp: nowSec + 3600 });
  const futureRes = decodeJwt(futureToken, { nowMs });
  assert.equal(futureRes.status, 'NOT_YET_VALID');

  const unsignedToken = makeToken({ alg: 'none', typ: 'JWT' }, { sub: 'anon' }, '');
  const unsignedRes = decodeJwt(unsignedToken, { nowMs });
  assert.equal(unsignedRes.status, 'NO_EXPIRY');
  assert.ok(unsignedRes.warnings.length >= 2);

  assert.throws(() => decodeJwt('only.two'), /expected 3 dot-separated parts/i);
});

test('hashText matches standard NIST SHA-256 and SHA-512 test vectors', async () => {
  const abc256 = await hashText('abc', 'SHA-256');
  assert.equal(
    abc256.hex,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
  );
  assert.equal(abc256.byteLength, 32);

  const empty256 = await hashText('', 'SHA-256');
  assert.equal(
    empty256.hex,
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );

  const sha512 = await hashText('abc', 'SHA-512');
  assert.equal(sha512.byteLength, 64);
  assert.ok(sha512.hex.startsWith('ddaf35a193617abacc417349ae204131'));

  await assert.rejects(() => hashText('abc', 'MD5'), /Unsupported hash algorithm/i);
});
