import test from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, formatUnifiedDiff, buildSideBySideRows } from '../src/tools/textDiff.js';

test('diffLines detects identical texts with zero additions or removals', () => {
  const res = diffLines('alpha\nbeta\ngamma', 'alpha\nbeta\ngamma');
  assert.equal(res.stats.identical, true);
  assert.equal(res.stats.added, 0);
  assert.equal(res.stats.removed, 0);
  assert.equal(res.stats.unchanged, 3);
  assert.equal(formatUnifiedDiff(res), '');
});

test('diffLines computes minimal LCS line-by-line additions and removals', () => {
  const left = ['line1', 'line2', 'line3', 'line4'].join('\n');
  const right = ['line1', 'line2-edited', 'line3', 'line4', 'line5'].join('\n');
  const res = diffLines(left, right);

  assert.equal(res.stats.identical, false);
  assert.equal(res.stats.removed, 1);
  assert.equal(res.stats.added, 2);
  assert.equal(res.stats.unchanged, 3);

  const types = res.ops.map((o) => `${o.type}:${o.line}`);
  assert.deepEqual(types, [
    'unchanged:line1',
    'removed:line2',
    'added:line2-edited',
    'unchanged:line3',
    'unchanged:line4',
    'added:line5'
  ]);
});

test('diffLines honors ignoreWhitespace and ignoreCase options', () => {
  const left = '  Hello   World  \nSecond Line';
  const right = 'hello world\nSECOND   LINE';

  const strict = diffLines(left, right);
  assert.equal(strict.stats.identical, false);
  assert.equal(strict.stats.removed, 2);
  assert.equal(strict.stats.added, 2);

  const wsOnly = diffLines(left, right, { ignoreWhitespace: true, ignoreCase: false });
  assert.equal(wsOnly.stats.identical, false);

  const both = diffLines(left, right, { ignoreWhitespace: true, ignoreCase: true });
  assert.equal(both.stats.identical, true);
  assert.equal(both.stats.unchanged, 2);
});

test('diffLines handles empty inputs and CRLF line endings cleanly', () => {
  const addedAll = diffLines('', 'a\r\nb');
  assert.equal(addedAll.stats.added, 2);
  assert.equal(addedAll.stats.removed, 0);

  const removedAll = diffLines('x\r\ny', '');
  assert.equal(removedAll.stats.removed, 2);
  assert.equal(removedAll.stats.added, 0);
});

test('formatUnifiedDiff produces standard GNU unified diff hunks and buildSideBySideRows pairs blocks', () => {
  const left = 'a\nb\nc\nd\ne\nf\ng\nh';
  const right = 'a\nb\nC_MOD\nd\ne\nf\ng\nh\ni';
  const res = diffLines(left, right);

  const unified = formatUnifiedDiff(res, {
    leftLabel: 'a/file.txt',
    rightLabel: 'b/file.txt',
    contextLines: 1
  });
  assert.ok(unified.startsWith('--- a/file.txt\n+++ b/file.txt\n'));
  assert.ok(unified.includes('@@ -2,3 +2,3 @@'));
  assert.ok(unified.includes('-c\n+C_MOD'));
  assert.ok(unified.includes('+i'));

  const rows = buildSideBySideRows(res.ops);
  const modRow = rows.find((r) => r.left?.text === 'c');
  assert.equal(modRow.right?.text, 'C_MOD');
  const appendedRow = rows[rows.length - 1];
  assert.equal(appendedRow.left, null);
  assert.equal(appendedRow.right?.text, 'i');
});
