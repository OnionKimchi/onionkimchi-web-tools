import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateJson,
  formatJson,
  minifyJson,
  diffJson,
  sortObjectKeysDeep
} from '../src/tools/jsonWorkbench.js';

test('validateJson succeeds for valid JSON and reports error details for invalid JSON', () => {
  const ok = validateJson('{"a": 1, "b": [true, null]}');
  assert.equal(ok.valid, true);
  assert.deepEqual(ok.value, { a: 1, b: [true, null] });

  const bad = validateJson('{\n  "a": 1,\n  "b": }\n');
  assert.equal(bad.valid, false);
  assert.ok(bad.error.message.length > 0);
  assert.equal(bad.error.line !== null || bad.error.message.length > 0, true);

  const empty = validateJson('   ');
  assert.equal(empty.valid, false);
});

test('formatJson supports custom indent and recursive key sorting without reordering arrays', () => {
  const raw = '{"z":1,"a":{"d":4,"b":2},"arr":[3,1,2]}';
  const res = formatJson(raw, { indent: 2, sortKeys: true });
  assert.equal(res.ok, true);
  assert.deepEqual(Object.keys(JSON.parse(res.output)), ['a', 'arr', 'z']);
  assert.deepEqual(Object.keys(JSON.parse(res.output).a), ['b', 'd']);
  assert.deepEqual(JSON.parse(res.output).arr, [3, 1, 2]);

  const tabRes = formatJson('{"k":1}', { indent: 'tab' });
  assert.ok(tabRes.output.includes('\t"k": 1'));
});

test('minifyJson removes whitespace and computes byte savings', () => {
  const pretty = '{\n  "hello": "world",\n  "items": [\n    1,\n    2,\n    3\n  ]\n}';
  const res = minifyJson(pretty);
  assert.equal(res.ok, true);
  assert.equal(res.output, '{"hello":"world","items":[1,2,3]}');
  assert.ok(res.stats.savedBytes > 0);
  assert.ok(res.stats.savedPercent > 0);
});

test('diffJson identifies added, removed, changed, and type_changed keys', () => {
  const left = JSON.stringify({
    keep: 'same',
    change: 1,
    removeMe: true,
    typeSwap: '42',
    nested: { a: 1, list: [10, 20] }
  });
  const right = JSON.stringify({
    keep: 'same',
    change: 2,
    addMe: 'new',
    typeSwap: 42,
    nested: { a: 1, list: [10, 25, 30] }
  });

  const res = diffJson(left, right);
  assert.equal(res.ok, true);
  assert.equal(res.summary.identical, false);
  assert.equal(res.summary.added, 2); // $.addMe, $.nested.list[2]
  assert.equal(res.summary.removed, 1); // $.removeMe
  assert.equal(res.summary.changed, 2); // $.change, $.nested.list[1]
  assert.equal(res.summary.type_changed, 1); // $.typeSwap

  const byPath = new Map(res.diffs.map((d) => [d.path, d]));
  assert.equal(byPath.get('$.addMe').type, 'added');
  assert.equal(byPath.get('$.removeMe').type, 'removed');
  assert.equal(byPath.get('$.change').before, 1);
  assert.equal(byPath.get('$.change').after, 2);
  assert.equal(byPath.get('$.typeSwap').type, 'type_changed');
  assert.equal(byPath.get('$.nested.list[1]').after, 25);
  assert.equal(byPath.get('$.nested.list[2]').type, 'added');
});

test('diffJson reports identical objects cleanly regardless of key order', () => {
  const res = diffJson('{"b":2,"a":1}', '{"a":1,"b":2}');
  assert.equal(res.ok, true);
  assert.equal(res.summary.identical, true);
  assert.equal(res.summary.total, 0);
  assert.deepEqual(sortObjectKeysDeep({ b: 2, a: 1 }), { a: 1, b: 2 });
});
