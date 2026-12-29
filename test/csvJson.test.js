import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UTF8_BOM,
  stripUtf8Bom,
  detectDelimiter,
  isFormulaInjectionRisk,
  sanitizeFormulaCell,
  parseCsv,
  csvToJson,
  jsonToCsv,
  sanitizeCsvText
} from '../src/tools/csvJson.js';

test('stripUtf8Bom removes leading BOM only', () => {
  assert.equal(stripUtf8Bom(`${UTF8_BOM}a,b\n1,2`), 'a,b\n1,2');
  assert.equal(stripUtf8Bom('a,b\n1,2'), 'a,b\n1,2');
});

test('detectDelimiter identifies comma, semicolon, tab, and pipe', () => {
  assert.equal(detectDelimiter('a,b,c\n1,2,3'), ',');
  assert.equal(detectDelimiter('a;b;c\n1;2;3'), ';');
  assert.equal(detectDelimiter('a\tb\tc\n1\t2\t3'), '\t');
  assert.equal(detectDelimiter('a|b|c\n1|2|3'), '|');
  // Ignores commas inside quoted fields when real delimiter is semicolon
  assert.equal(detectDelimiter('"a,1";"b,2";"c,3"\n"x,y";"z,w";"1,2"'), ';');
});

test('parseCsv handles RFC 4180 quotes, escaped quotes, embedded newlines, and CRLF', () => {
  const input = `${UTF8_BOM}name,bio\r\n"Kim, ""Mina""","Line 1\r\nLine 2"\r\nAlex,Simple\r\n`;
  const parsed = parseCsv(input);
  assert.equal(parsed.delimiter, ',');
  assert.deepEqual(parsed.headers, ['name', 'bio']);
  assert.equal(parsed.records.length, 2);
  assert.equal(parsed.records[0].name, 'Kim, "Mina"');
  assert.equal(parsed.records[0].bio, 'Line 1\r\nLine 2');
  assert.equal(parsed.records[1].name, 'Alex');
});

test('parseCsv throws on unclosed quoted field', () => {
  assert.throws(() => parseCsv('a,b\n"unclosed,2'), /unclosed quoted field/i);
});

test('OWASP formula-injection detection and neutralization', () => {
  for (const payload of ['=1+1', '+cmd|calc', '-2+3', '@SUM(A1)', '\t=1', '  =HYPERLINK()']) {
    assert.equal(isFormulaInjectionRisk(payload), true, `Expected risk for ${JSON.stringify(payload)}`);
    const res = sanitizeFormulaCell(payload);
    assert.equal(res.sanitized, true);
    assert.equal(res.value, `'${payload}`);
  }

  assert.equal(isFormulaInjectionRisk('Hello world'), false);
  assert.equal(isFormulaInjectionRisk('-42.5', { allowPlainNumbers: false }), true);
  assert.equal(isFormulaInjectionRisk('-42.5', { allowPlainNumbers: true }), false);
});

test('csvToJson converts and optionally sanitizes formulas', () => {
  const csv = 'user;formula\nAlice;=SUM(1,2)\nBob;Safe';
  const res = csvToJson(csv, { sanitizeFormulas: true });
  assert.equal(res.delimiter, ';');
  assert.equal(res.rowCount, 2);
  assert.equal(res.sanitizedCount, 1);
  assert.equal(res.records[0].formula, "'=SUM(1,2)");
  assert.equal(JSON.parse(res.json)[1].user, 'Bob');
});

test('jsonToCsv supports union keys, nested objects, UTF-8 BOM, and formula sanitization', () => {
  const json = JSON.stringify([
    { name: 'Minji', note: '=1+1', meta: { tier: 'pro' } },
    { name: 'Alex', extra: '@SUM(A1)' }
  ]);
  const res = jsonToCsv(json, { includeBom: true, sanitizeFormulas: true });
  assert.ok(res.csv.startsWith(UTF8_BOM));
  assert.equal(res.sanitizedCount, 2);
  assert.deepEqual(res.headers, ['name', 'note', 'meta', 'extra']);

  // Round-trip parse back
  const reparsed = parseCsv(res.csv);
  assert.equal(reparsed.records[0].note, "'=1+1");
  assert.equal(reparsed.records[0].meta, '{"tier":"pro"}');
  assert.equal(reparsed.records[1].extra, "'@SUM(A1)");
});

test('sanitizeCsvText neutralizes dangerous cells directly in CSV', () => {
  const csv = 'name,note\nKim,+2+3\nLee,normal';
  const res = sanitizeCsvText(csv, { includeBom: true });
  assert.ok(res.csv.startsWith(UTF8_BOM));
  assert.equal(res.sanitizedCount, 1);
  assert.ok(res.csv.includes("'+2+3"));
});
