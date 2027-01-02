import test from 'node:test';
import assert from 'node:assert/strict';
import { formatSql, minifySql, lintSql } from '../src/tools/sqlFormatter.js';

test('formatSql formats clauses with clean indentation and supports upper/lower keyword casing', () => {
  const raw =
    "select u.id, u.email from users u inner join orders o on o.user_id = u.id where u.active = 1 and o.total > 50 group by u.id, u.email order by u.id desc limit 10;";

  const upper = formatSql(raw, { keywordCase: 'upper', indent: '2' });
  assert.equal(upper.ok, true);
  assert.equal(upper.statementCount, 1);
  assert.ok(upper.formatted.includes('SELECT\n  u.id,\n  u.email'));
  assert.ok(upper.formatted.includes('\nFROM users u'));
  assert.ok(upper.formatted.includes('\nINNER JOIN orders o'));
  assert.ok(upper.formatted.includes('\nWHERE u.active = 1'));
  assert.ok(upper.formatted.includes('\n  AND o.total > 50'));
  assert.ok(upper.formatted.includes('\nGROUP BY u.id, u.email'));
  assert.ok(upper.formatted.includes('\nORDER BY u.id DESC'));
  assert.ok(upper.formatted.includes('\nLIMIT 10;'));

  const lower = formatSql(raw, { keywordCase: 'lower', indent: '2' });
  assert.ok(lower.formatted.includes('select\n  u.id'));
  assert.ok(lower.formatted.includes('\nfrom users u'));
  assert.ok(lower.formatted.includes('\nwhere u.active = 1'));
});

test('formatSql preserves content inside string literals and comments verbatim', () => {
  const raw = "select 'select from where' as msg -- keep lowercase select\nfrom notes;";
  const res = formatSql(raw, { keywordCase: 'upper' });
  assert.equal(res.ok, true);
  assert.ok(res.formatted.includes("'select from where'"));
  assert.ok(res.formatted.includes('-- keep lowercase select'));
});

test('minifySql collapses whitespace and strips comments safely', () => {
  const raw = "SELECT id, name\n-- strip comment\nFROM users\nWHERE name = 'a   b';";
  const res = minifySql(raw);
  assert.equal(res.ok, true);
  assert.equal(res.output, "SELECT id, name FROM users WHERE name = 'a   b';");
});

test('lintSql flags DELETE/UPDATE without WHERE, DROP, TRUNCATE, SELECT *, and unparameterized concat', () => {
  const risky = [
    'DELETE FROM sessions;',
    "UPDATE accounts SET role = 'admin';",
    'DROP TABLE old_logs;',
    'DROP DATABASE analytics;',
    'TRUNCATE TABLE temp_imports;',
    'SELECT * FROM users WHERE id = 1;',
    "SELECT id FROM users WHERE email = '' + userInput;",
    "SELECT id FROM users WHERE name = '${rawName}';"
  ].join('\n');

  const res = lintSql(risky);
  const rules = res.findings.map((f) => f.rule);

  assert.equal(res.summary.safe, false);
  assert.ok(rules.includes('DELETE_WITHOUT_WHERE'));
  assert.ok(rules.includes('UPDATE_WITHOUT_WHERE'));
  assert.equal(rules.filter((r) => r === 'DROP_DESTRUCTIVE').length, 2);
  assert.ok(rules.includes('TRUNCATE_TABLE'));
  assert.ok(rules.includes('SELECT_STAR'));
  assert.equal(rules.filter((r) => r === 'UNPARAMETERIZED_CONCAT').length, 2);
});

test('lintSql passes safe parameterized queries including COUNT(*) and WHERE clauses', () => {
  const safe = [
    'SELECT id, COUNT(*) AS cnt FROM orders WHERE user_id = $1 GROUP BY id;',
    'UPDATE accounts SET verified = TRUE WHERE id = $1;',
    'DELETE FROM sessions WHERE expires_at < NOW();'
  ].join('\n');

  const res = lintSql(safe);
  assert.equal(res.summary.safe, true);
  assert.equal(res.summary.total, 0);
});
