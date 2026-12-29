import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCron, explainCron, getNextCronRuns } from '../src/tools/cronExplainer.js';

test('parseCron supports aliases, named months/days, and 7 as Sunday', () => {
  const daily = parseCron('@daily');
  assert.equal(daily.normalized, '0 0 * * *');
  assert.deepEqual(daily.minute.sorted, [0]);
  assert.deepEqual(daily.hour.sorted, [0]);

  const named = parseCron('15 9 * JAN,DEC MON-FRI');
  assert.deepEqual(named.month.sorted, [1, 12]);
  assert.deepEqual(named.dayOfWeek.sorted, [1, 2, 3, 4, 5]);

  const sunday7 = parseCron('0 3 * * 7');
  assert.deepEqual(sunday7.dayOfWeek.sorted, [0]);
});

test('parseCron rejects invalid expressions cleanly', () => {
  assert.throws(() => parseCron(''), /cannot be empty/i);
  assert.throws(() => parseCron('* * *'), /Expected 5 cron fields/i);
  assert.throws(() => parseCron('65 * * * *'), /out of allowed range/i);
  assert.throws(() => parseCron('*/0 * * * *'), /Invalid step/i);
});

test('explainCron generates accurate human descriptions', () => {
  const weekdays = explainCron('30 8 * * 1-5');
  assert.match(weekdays.summary, /At 08:30, Monday through Friday\./);
  assert.equal(weekdays.fields.length, 5);

  const step5 = explainCron('*/5 * * * *');
  assert.match(step5.summary, /Every 5 minutes/);

  const orSemantics = explainCron('0 9 13 * 5');
  assert.match(orSemantics.summary, /OR on Friday/);
});

test('getNextCronRuns computes exact next 10 runs in UTC and Asia/Seoul', () => {
  const startUtc = new Date('2026-01-01T00:00:00Z');
  const runs = getNextCronRuns('*/15 * * * *', { count: 10, timeZone: 'UTC', startDate: startUtc });
  assert.equal(runs.length, 10);
  assert.equal(runs[0].iso, '2026-01-01T00:15:00.000Z');
  assert.equal(runs[1].iso, '2026-01-01T00:30:00.000Z');
  assert.equal(runs[3].iso, '2026-01-01T01:00:00.000Z');

  // 09:00 Asia/Seoul (UTC+9) == 00:00 UTC
  const kstRuns = getNextCronRuns('0 9 * * *', {
    count: 3,
    timeZone: 'Asia/Seoul',
    startDate: new Date('2026-03-01T23:30:00Z')
  });
  assert.equal(kstRuns.length, 3);
  assert.equal(kstRuns[0].iso, '2026-03-02T00:00:00.000Z');
  assert.equal(kstRuns[1].iso, '2026-03-03T00:00:00.000Z');
  assert.equal(kstRuns[2].iso, '2026-03-04T00:00:00.000Z');
});

test('getNextCronRuns handles month-skipping and invalid timezones', () => {
  const yearly = getNextCronRuns('@yearly', {
    count: 2,
    timeZone: 'UTC',
    startDate: new Date('2026-06-15T10:00:00Z')
  });
  assert.equal(yearly.length, 2);
  assert.equal(yearly[0].iso, '2027-01-01T00:00:00.000Z');
  assert.equal(yearly[1].iso, '2028-01-01T00:00:00.000Z');

  assert.throws(
    () => getNextCronRuns('* * * * *', { timeZone: 'Mars/Olympus_Mons' }),
    /Invalid IANA timezone/i
  );
});
