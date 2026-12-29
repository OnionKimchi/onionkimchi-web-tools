/**
 * Standard 5-Field Cron Expression Parser, Human Explainer & Timezone-Aware Next-Runs Simulator.
 * Pure JavaScript using Intl.DateTimeFormat — zero external libraries.
 */

const ALIAS_MAP = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *'
};

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

const DOW_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const DOW_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const CRON_PRESETS = [
  { label: 'Every 5 minutes', expression: '*/5 * * * *' },
  { label: 'Every hour (on the hour)', expression: '0 * * * *' },
  { label: 'Daily at 09:00', expression: '0 9 * * *' },
  { label: 'Weekdays at 08:30', expression: '30 8 * * 1-5' },
  { label: 'Every Sunday at 03:00', expression: '0 3 * * 0' },
  { label: '1st of every month at 00:00', expression: '0 0 1 * *' },
  { label: 'Every 15 min during business hours', expression: '*/15 9-17 * * MON-FRI' },
  { label: 'Quarterly (Jan/Apr/Jul/Oct 1st)', expression: '0 0 1 1,4,7,10 *' }
];

export const COMMON_TIMEZONES = [
  'UTC',
  'Asia/Seoul',
  'Asia/Tokyo',
  'Asia/Singapore',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Australia/Sydney'
];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseValue(token, min, max, nameMap = null, map7To0 = false) {
  const upper = token.toUpperCase();
  let num;
  if (nameMap && Object.prototype.hasOwnProperty.call(nameMap, upper)) {
    num = nameMap[upper];
  } else if (/^\d+$/.test(upper)) {
    num = Number(upper);
  } else {
    throw new Error(`Invalid cron token "${token}".`);
  }

  if (map7To0 && num === 7) num = 0;
  if (num < min || num > max) {
    throw new Error(`Value "${token}" out of allowed range ${min}-${max}.`);
  }
  return num;
}

function parseField(raw, { min, max, nameMap = null, map7To0 = false, fieldName }) {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error(`Empty ${fieldName} field.`);
  }

  const values = new Set();
  const segments = trimmed.split(',');

  for (const segment of segments) {
    if (!segment) {
      throw new Error(`Invalid empty list item in ${fieldName} field "${raw}".`);
    }

    const slashParts = segment.split('/');
    if (slashParts.length > 2) {
      throw new Error(`Invalid step syntax "${segment}" in ${fieldName}.`);
    }

    const [rangePart, stepStr] = slashParts;
    let step = 1;
    if (stepStr !== undefined) {
      if (!/^\d+$/.test(stepStr) || Number(stepStr) <= 0) {
        throw new Error(`Invalid step "${stepStr}" in ${fieldName}.`);
      }
      step = Number(stepStr);
    }

    let start;
    let end;

    if (rangePart === '*') {
      start = min;
      end = max;
    } else if (rangePart.includes('-')) {
      const bounds = rangePart.split('-');
      if (bounds.length !== 2) {
        throw new Error(`Invalid range "${rangePart}" in ${fieldName}.`);
      }
      start = parseValue(bounds[0], min, max, nameMap, map7To0);
      end = parseValue(bounds[1], min, max, nameMap, map7To0);
      // Special case: FRI-SUN or 5-7 where 7 mapped to 0
      if (map7To0 && end === 0 && bounds[1] === '7') {
        end = 7;
      }
      if (start > end) {
        throw new Error(`Range start exceeds end in "${rangePart}" (${fieldName}).`);
      }
    } else {
      const single = parseValue(rangePart, min, max, nameMap, map7To0);
      if (stepStr !== undefined) {
        start = single;
        end = max;
      } else {
        values.add(single);
        continue;
      }
    }

    for (let v = start; v <= end; v += step) {
      values.add(map7To0 && v === 7 ? 0 : v);
    }
  }

  const sorted = Array.from(values).sort((a, b) => a - b);
  return {
    raw: trimmed,
    values: new Set(sorted),
    sorted,
    isWildcard: trimmed === '*'
  };
}

/**
 * Parse a standard 5-field cron expression or @alias.
 */
export function parseCron(expression) {
  if (typeof expression !== 'string' || !expression.trim()) {
    throw new Error('Cron expression cannot be empty.');
  }

  const trimmed = expression.trim();
  const normalized = ALIAS_MAP[trimmed.toLowerCase()] || trimmed;
  const parts = normalized.split(/\s+/);

  if (parts.length !== 5) {
    throw new Error(
      `Expected 5 cron fields (minute hour day-of-month month day-of-week), got ${parts.length}.`
    );
  }

  const monthMap = Object.fromEntries(MONTH_NAMES.map((name, idx) => [name, idx + 1]));
  const dowMap = Object.fromEntries(DOW_NAMES.map((name, idx) => [name, idx]));

  const minute = parseField(parts[0], { min: 0, max: 59, fieldName: 'minute' });
  const hour = parseField(parts[1], { min: 0, max: 23, fieldName: 'hour' });
  const dayOfMonth = parseField(parts[2], { min: 1, max: 31, fieldName: 'day-of-month' });
  const month = parseField(parts[3], { min: 1, max: 12, nameMap: monthMap, fieldName: 'month' });
  const dayOfWeek = parseField(parts[4], {
    min: 0,
    max: 7,
    nameMap: dowMap,
    map7To0: true,
    fieldName: 'day-of-week'
  });

  return {
    expression: trimmed,
    normalized,
    minute,
    hour,
    dayOfMonth,
    month,
    dayOfWeek
  };
}

function describeFieldList(field, formatter = (v) => String(v), noun = '') {
  if (field.isWildcard) return `Every ${noun}`.trim();
  if (field.raw.startsWith('*/')) {
    const step = field.raw.slice(2);
    return `Every ${step} ${noun}s`;
  }
  const items = field.sorted.map(formatter);
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

/**
 * Produce a clear human-readable English description and field breakdown.
 */
export function explainCron(expression) {
  const parsed = parseCron(expression);
  const { minute, hour, dayOfMonth, month, dayOfWeek } = parsed;

  // Time phrase
  let timePhrase;
  if (minute.isWildcard && hour.isWildcard) {
    timePhrase = 'Every minute';
  } else if (minute.raw.startsWith('*/') && hour.isWildcard) {
    timePhrase = `Every ${minute.raw.slice(2)} minutes`;
  } else if (minute.sorted.length === 1 && hour.isWildcard) {
    timePhrase =
      minute.sorted[0] === 0
        ? 'Every hour on the hour'
        : `At minute ${pad2(minute.sorted[0])} past every hour`;
  } else if (minute.sorted.length === 1 && hour.sorted.length === 1) {
    timePhrase = `At ${pad2(hour.sorted[0])}:${pad2(minute.sorted[0])}`;
  } else if (minute.raw.startsWith('*/') && !hour.isWildcard) {
    timePhrase = `Every ${minute.raw.slice(2)} minutes, during hours ${hour.raw}`;
  } else {
    timePhrase = `At minute ${minute.raw} past hour ${hour.raw}`;
  }

  // Day & Month clauses
  const clauses = [timePhrase];

  if (!dayOfMonth.isWildcard && !dayOfWeek.isWildcard) {
    clauses.push(
      `on day ${describeFieldList(dayOfMonth)} of the month OR on ${describeFieldList(
        dayOfWeek,
        (d) => DOW_FULL[d]
      )}`
    );
  } else if (!dayOfMonth.isWildcard) {
    clauses.push(`on day ${describeFieldList(dayOfMonth)} of the month`);
  } else if (!dayOfWeek.isWildcard) {
    if (dayOfWeek.sorted.join(',') === '1,2,3,4,5') {
      clauses.push('Monday through Friday');
    } else if (dayOfWeek.sorted.join(',') === '0,6') {
      clauses.push('on weekends (Saturday and Sunday)');
    } else {
      clauses.push(`on ${describeFieldList(dayOfWeek, (d) => DOW_FULL[d])}`);
    }
  } else {
    clauses.push('every day');
  }

  if (!month.isWildcard) {
    clauses.push(`in ${describeFieldList(month, (m) => MONTH_FULL[m - 1])}`);
  }

  const summary = clauses.join(', ') + '.';

  return {
    expression: parsed.expression,
    normalized: parsed.normalized,
    summary,
    fields: [
      {
        name: 'Minute (0–59)',
        raw: minute.raw,
        description: describeFieldList(minute, (v) => pad2(v), 'minute')
      },
      {
        name: 'Hour (0–23)',
        raw: hour.raw,
        description: describeFieldList(hour, (v) => `${pad2(v)}:00`, 'hour')
      },
      {
        name: 'Day of Month (1–31)',
        raw: dayOfMonth.raw,
        description: describeFieldList(dayOfMonth, (v) => String(v), 'day')
      },
      {
        name: 'Month (1–12)',
        raw: month.raw,
        description: describeFieldList(month, (m) => MONTH_FULL[m - 1], 'month')
      },
      {
        name: 'Day of Week (0–6)',
        raw: dayOfWeek.raw,
        description: describeFieldList(dayOfWeek, (d) => DOW_FULL[d], 'day of week')
      }
    ]
  };
}

function getZonedParts(date, formatter) {
  const parts = formatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const weekdayIndex = DOW_NAMES.indexOf(map.weekday.slice(0, 3).toUpperCase());
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) === 24 ? 0 : Number(map.hour),
    minute: Number(map.minute),
    dayOfWeek: weekdayIndex >= 0 ? weekdayIndex : 0
  };
}

function matchesDay(parsed, day, dayOfWeek) {
  const domMatch = parsed.dayOfMonth.values.has(day);
  const dowMatch = parsed.dayOfWeek.values.has(dayOfWeek);

  if (!parsed.dayOfMonth.isWildcard && !parsed.dayOfWeek.isWildcard) {
    // Standard Vixie cron OR semantics when both DOM and DOW are restricted
    return domMatch || dowMatch;
  }
  return domMatch && dowMatch;
}

/**
 * Simulate the next N execution timestamps for a cron expression in a given IANA timezone.
 */
export function getNextCronRuns(
  expression,
  { count = 10, timeZone = 'UTC', startDate = new Date(), maxYearsToSearch = 4 } = {}
) {
  const parsed = parseCron(expression);
  const safeCount = Math.max(1, Math.min(50, Number(count) || 10));

  // Validate timezone & build formatters
  let partsFormatter;
  let displayFormatter;
  try {
    partsFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      weekday: 'short',
      hour12: false
    });
    displayFormatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZoneName: 'short'
    });
  } catch {
    throw new Error(`Invalid IANA timezone: "${timeZone}".`);
  }

  const baseDate = startDate instanceof Date ? startDate : new Date(startDate);
  if (Number.isNaN(baseDate.getTime())) {
    throw new Error('Invalid start date.');
  }

  // Start at the next whole minute strictly after baseDate
  let cursorMs = Math.floor(baseDate.getTime() / 60000) * 60000 + 60000;
  const maxCursorMs = cursorMs + maxYearsToSearch * 366 * 24 * 60 * 60 * 1000;
  const results = [];
  let iterations = 0;
  const maxIterations = 250000;

  while (results.length < safeCount && cursorMs <= maxCursorMs && iterations < maxIterations) {
    iterations++;
    const candidate = new Date(cursorMs);
    const z = getZonedParts(candidate, partsFormatter);

    if (!parsed.month.values.has(z.month)) {
      // Jump ahead by ~24 hours (safe for any timezone offset/DST) until month changes
      cursorMs += 24 * 60 * 60 * 1000;
      cursorMs -= (z.hour * 60 + z.minute) * 60000;
      if (cursorMs <= candidate.getTime()) {
        cursorMs = candidate.getTime() + 60 * 60 * 1000;
      }
      continue;
    }

    if (!matchesDay(parsed, z.day, z.dayOfWeek)) {
      // Advance to near the start of next day
      const minutesLeftInDay = Math.max(1, (23 - z.hour) * 60 + (60 - z.minute));
      // Subtract 60 min cushion in case of DST spring-forward, minimum +1 min
      const jumpMinutes = minutesLeftInDay > 90 ? minutesLeftInDay - 60 : minutesLeftInDay;
      cursorMs += jumpMinutes * 60000;
      continue;
    }

    if (!parsed.hour.values.has(z.hour)) {
      const minutesLeftInHour = Math.max(1, 60 - z.minute);
      cursorMs += minutesLeftInHour * 60000;
      continue;
    }

    if (!parsed.minute.values.has(z.minute)) {
      const nextMin = parsed.minute.sorted.find((m) => m > z.minute);
      const stepMins = nextMin !== undefined ? nextMin - z.minute : 60 - z.minute;
      cursorMs += Math.max(1, stepMins) * 60000;
      continue;
    }

    results.push({
      iso: candidate.toISOString(),
      localFormatted: displayFormatter.format(candidate),
      epochMs: cursorMs
    });
    cursorMs += 60000;
  }

  return results;
}
