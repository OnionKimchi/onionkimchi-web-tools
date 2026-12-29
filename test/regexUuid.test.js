import test from 'node:test';
import assert from 'node:assert/strict';
import {
  explainRegexFlags,
  testRegex,
  generateUuids,
  generatePasswords,
  estimatePasswordEntropy,
  classifyPasswordStrength
} from '../src/tools/regexUuid.js';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test('explainRegexFlags validates and explains JavaScript RegExp flags', () => {
  const ok = explainRegexFlags('gim');
  assert.equal(ok.valid, true);
  assert.equal(ok.flags, 'gim');
  assert.equal(ok.descriptions.length, 3);

  const bad = explainRegexFlags('gz');
  assert.equal(bad.valid, false);
  assert.deepEqual(bad.invalidFlags, ['z']);
});

test('testRegex extracts numbered/named groups, guards zero-length matches, and escapes HTML', () => {
  const res = testRegex('(?<key>\\w+)=(?<val>\\d+)', 'g', 'a=10 & b=20 <script>');
  assert.equal(res.valid, true);
  assert.equal(res.matchCount, 2);
  assert.deepEqual(res.matches[0].namedGroups, { key: 'a', val: '10' });
  assert.deepEqual(res.matches[1].groups, ['b', '20']);
  assert.ok(res.highlightedHtml.includes('&lt;script&gt;'));
  assert.ok(!res.highlightedHtml.includes('<script>'));

  // Zero-length match must not hang
  const zeroLen = testRegex('(?=a)', 'g', 'aba');
  assert.equal(zeroLen.valid, true);
  assert.equal(zeroLen.matchCount, 2);

  // Invalid regex returns structured error
  const invalid = testRegex('[unclosed', 'g', 'abc');
  assert.equal(invalid.valid, false);
  assert.ok(invalid.error.length > 0);
});

test('generateUuids generates unique RFC 4122 v4 UUIDs in requested formats', () => {
  const list = generateUuids({ count: 25 });
  assert.equal(list.length, 25);
  assert.equal(new Set(list).size, 25);
  for (const id of list) {
    assert.match(id, UUID_V4_RE);
  }

  const compactUpper = generateUuids({ count: 2, uppercase: true, hyphens: false });
  assert.match(compactUpper[0], /^[0-9A-F]{32}$/);

  const urn = generateUuids({ count: 1, format: 'urn' })[0];
  assert.ok(urn.startsWith('urn:uuid:'));

  const braces = generateUuids({ count: 1, format: 'braces' })[0];
  assert.ok(braces.startsWith('{') && braces.endsWith('}'));

  assert.throws(() => generateUuids({ count: 0 }), /between 1 and 1000/i);
});

test('generatePasswords enforces character classes, ambiguity exclusion, and entropy', () => {
  const res = generatePasswords({
    count: 10,
    length: 24,
    uppercase: true,
    lowercase: true,
    numbers: true,
    symbols: true,
    excludeAmbiguous: true
  });

  assert.equal(res.passwords.length, 10);
  assert.equal(res.strength, 'Very Strong');
  assert.ok(res.entropyBits > 100);

  for (const pw of res.passwords) {
    assert.equal(pw.length, 24);
    assert.match(pw, /[A-Z]/);
    assert.match(pw, /[a-z]/);
    assert.match(pw, /[0-9]/);
    assert.ok(!/[0O1lI|`'"]/.test(pw));
  }

  assert.equal(classifyPasswordStrength(estimatePasswordEntropy(8, 26)), 'Weak');
  assert.throws(
    () => generatePasswords({ uppercase: false, lowercase: false, numbers: false, symbols: false }),
    /at least one character set/i
  );
});
