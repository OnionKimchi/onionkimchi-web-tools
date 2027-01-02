import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAJOR_TIMEZONES,
  parseTimestampInput,
  formatRelativeDelta,
  convertAcrossTimezones,
  buildEpochFromDateTime
} from '../src/tools/timestampConverter.js';

test('parseTimestampInput auto-detects Unix seconds, milliseconds, and ISO 8601', () => {
  const ref = new Date('2026-01-01T00:00:00.000Z');

  const sec = parseTimestampInput('1700000000', { now: ref });
  assert.equal(sec.ok, true);
  assert.equal(sec.detectedFormat, 'unix-seconds');
  assert.equal(sec.epochSeconds, 1700000000);
  assert.equal(sec.epochMilliseconds, 1700000000000);
  assert.equal(sec.isoUtc, '2023-11-14T22:13:20.000Z');

  const ms = parseTimestampInput('1700000000123', { now: ref });
  assert.equal(ms.ok, true);
  assert.equal(ms.detectedFormat, 'unix-milliseconds');
  assert.equal(ms.epochSeconds, 1700000000);
  assert.equal(ms.epochMilliseconds, 1700000000123);
  assert.equal(ms.isoUtc, '2023-11-14T22:13:20.123Z');

  const iso = parseTimestampInput('2026-07-15T09:30:00Z', { now: ref });
  assert.equal(iso.ok, true);
  assert.equal(iso.detectedFormat, 'iso-8601');
  assert.equal(iso.isoUtc, '2026-07-15T09:30:00.000Z');
  assert.equal(iso.epochSeconds, 1784107800);
});

test('parseTimestampInput rejects invalid inputs cleanly', () => {
  assert.equal(parseTimestampInput('').ok, false);
  assert.equal(parseTimestampInput('not-a-timestamp').ok, false);
});

test('formatRelativeDelta reports past, future, and just now accurately', () => {
  const base = Date.UTC(2026, 0, 1, 12, 0, 0);
  assert.equal(formatRelativeDelta(base, base), 'just now');
  assert.equal(formatRelativeDelta(base + 5 * 60 * 1000, base), 'in 5 minutes');
  assert.equal(formatRelativeDelta(base - (3 * 3600 + 20 * 60) * 1000, base), '3 hours, 20 minutes ago');
});

test('convertAcrossTimezones covers all 7 major IANA timezones with accurate offsets', () => {
  // 2026-01-15T00:00:00.000Z (Winter: NY is UTC-5, LA is UTC-8, Seoul/Tokyo UTC+9, Sydney UTC+11)
  const epochMs = Date.UTC(2026, 0, 15, 0, 0, 0);
  const rows = convertAcrossTimezones(epochMs, MAJOR_TIMEZONES);

  assert.equal(rows.length, 7);
  const byTz = new Map(rows.map((r) => [r.timeZone, r]));
  assert.ok(byTz.has('UTC'));
  assert.ok(byTz.has('Asia/Seoul'));
  assert.ok(byTz.has('America/New_York'));
  assert.ok(byTz.has('America/Los_Angeles'));
  assert.ok(byTz.has('Europe/London'));
  assert.ok(byTz.has('Asia/Tokyo'));
  assert.ok(byTz.has('Australia/Sydney'));

  assert.equal(byTz.get('UTC').formatted, '2026-01-15 00:00:00');
  assert.equal(byTz.get('Asia/Seoul').formatted, '2026-01-15 09:00:00');
  assert.equal(byTz.get('Asia/Tokyo').formatted, '2026-01-15 09:00:00');
  assert.equal(byTz.get('America/New_York').formatted, '2026-01-14 19:00:00');
  assert.equal(byTz.get('America/Los_Angeles').formatted, '2026-01-14 16:00:00');
  assert.equal(byTz.get('Europe/London').formatted, '2026-01-15 00:00:00');
  assert.equal(byTz.get('Australia/Sydney').formatted, '2026-01-15 11:00:00');
});

test('buildEpochFromDateTime builds accurate epoch for UTC and IANA timezones and rejects invalid dates', () => {
  const utc = buildEpochFromDateTime({
    year: 2026,
    month: 1,
    day: 15,
    hour: 0,
    minute: 0,
    second: 0,
    timeZone: 'UTC'
  });
  assert.equal(utc.ok, true);
  assert.equal(utc.isoUtc, '2026-01-15T00:00:00.000Z');

  // 2026-01-15 09:00:00 in Asia/Seoul == 2026-01-15T00:00:00.000Z
  const seoul = buildEpochFromDateTime({
    year: 2026,
    month: 1,
    day: 15,
    hour: 9,
    minute: 0,
    second: 0,
    millisecond: 250,
    timeZone: 'Asia/Seoul'
  });
  assert.equal(seoul.ok, true);
  assert.equal(seoul.epochSeconds, utc.epochSeconds);
  assert.equal(seoul.epochMilliseconds, utc.epochMilliseconds + 250);

  // Reject impossible calendar date Feb 30
  const invalid = buildEpochFromDateTime({
    year: 2026,
    month: 2,
    day: 30,
    timeZone: 'UTC'
  });
  assert.equal(invalid.ok, false);
});
