/**
 * Unix Timestamp & IANA Timezone Converter.
 * Auto-detects seconds, milliseconds, microseconds, nanoseconds, and ISO 8601 strings.
 * 100% pure JavaScript using Intl.DateTimeFormat — zero external libraries.
 */

export const MAJOR_TIMEZONES = [
  'UTC',
  'Asia/Seoul',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Tokyo',
  'Australia/Sydney'
];

function pad2(n) {
  return String(Math.trunc(n)).padStart(2, '0');
}

function pad3(n) {
  return String(Math.trunc(n)).padStart(3, '0');
}

/**
 * Parse a numeric Unix epoch (seconds/ms/us/ns) or ISO 8601 / RFC date string.
 */
export function parseTimestampInput(rawInput, { now = new Date() } = {}) {
  const referenceMs = now instanceof Date ? now.getTime() : Number(now);
  if (typeof rawInput !== 'string' || !rawInput.trim()) {
    return { ok: false, error: 'Enter a Unix timestamp (seconds or ms) or an ISO 8601 date string.' };
  }

  const trimmed = rawInput.trim();

  if (trimmed.toLowerCase() === 'now') {
    const ms = Math.trunc(referenceMs);
    return buildParsedPayload(ms, 'now', referenceMs);
  }

  // Pure numeric timestamp (optional leading minus and decimal fraction)
  if (/^[+-]?\d+(?:\.\d+)?$/.test(trimmed)) {
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      return { ok: false, error: 'Timestamp number is out of range.' };
    }

    const abs = Math.abs(num);
    let epochMs;
    let detectedFormat;

    if (abs < 1e11) {
      // Seconds (covers dates from -3170 to +5138)
      epochMs = Math.round(num * 1000);
      detectedFormat = 'unix-seconds';
    } else if (abs < 1e14) {
      // Milliseconds
      epochMs = Math.round(num);
      detectedFormat = 'unix-milliseconds';
    } else if (abs < 1e17) {
      // Microseconds
      epochMs = Math.round(num / 1000);
      detectedFormat = 'unix-microseconds';
    } else {
      // Nanoseconds
      epochMs = Math.round(num / 1e6);
      detectedFormat = 'unix-nanoseconds';
    }

    const d = new Date(epochMs);
    if (Number.isNaN(d.getTime())) {
      return { ok: false, error: 'Numeric timestamp exceeds valid JavaScript Date bounds.' };
    }
    return buildParsedPayload(epochMs, detectedFormat, referenceMs);
  }

  // ISO 8601 or date string
  const isoPattern =
    /^\d{4}-\d{2}-\d{2}(?:[T\s]\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/i;
  const isIso = isoPattern.test(trimmed);

  let normalizedStr = trimmed;
  if (isIso) {
    // Normalize space separator to T; if no timezone suffix, treat as UTC for deterministic parsing
    normalizedStr = trimmed.replace(' ', 'T');
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalizedStr)) {
      normalizedStr += 'T00:00:00.000Z';
    } else if (!/(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalizedStr)) {
      normalizedStr += 'Z';
    }
  }

  const parsedMs = Date.parse(normalizedStr);
  if (Number.isNaN(parsedMs)) {
    return {
      ok: false,
      error: `Could not parse "${trimmed}" as a Unix timestamp or ISO 8601 / date string.`
    };
  }

  return buildParsedPayload(parsedMs, isIso ? 'iso-8601' : 'date-string', referenceMs);
}

function buildParsedPayload(epochMs, detectedFormat, referenceMs) {
  const date = new Date(epochMs);
  return {
    ok: true,
    error: null,
    detectedFormat,
    epochSeconds: Math.floor(epochMs / 1000),
    epochMilliseconds: epochMs,
    isoUtc: date.toISOString(),
    utcString: date.toUTCString(),
    relativeDelta: formatRelativeDelta(epochMs, referenceMs)
  };
}

/**
 * Format a deterministic human-readable relative delta between targetMs and referenceMs.
 */
export function formatRelativeDelta(targetMs, referenceMs = Date.now()) {
  const diffMs = targetMs - referenceMs;
  const absSec = Math.round(Math.abs(diffMs) / 1000);

  if (absSec < 2) {
    return 'just now';
  }

  const units = [
    { name: 'year', secs: 365 * 24 * 3600 },
    { name: 'month', secs: 30 * 24 * 3600 },
    { name: 'day', secs: 24 * 3600 },
    { name: 'hour', secs: 3600 },
    { name: 'minute', secs: 60 },
    { name: 'second', secs: 1 }
  ];

  let remaining = absSec;
  const parts = [];
  for (const unit of units) {
    if (remaining >= unit.secs) {
      const count = Math.floor(remaining / unit.secs);
      remaining %= unit.secs;
      parts.push(`${count} ${unit.name}${count === 1 ? '' : 's'}`);
      if (parts.length === 2) break;
    }
  }

  const phrase = parts.join(', ');
  return diffMs >= 0 ? `in ${phrase}` : `${phrase} ago`;
}

/**
 * Format a timestamp across multiple IANA timezones.
 */
export function convertAcrossTimezones(epochMs, timeZones = MAJOR_TIMEZONES) {
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    throw new Error('Invalid epoch milliseconds.');
  }

  return timeZones.map((timeZone) => {
    const partsFmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      weekday: 'short',
      hour12: false,
      timeZoneName: 'shortOffset'
    });

    const parts = partsFmt.formatToParts(date);
    const map = {};
    for (const p of parts) {
      if (p.type !== 'literal') map[p.type] = p.value;
    }

    const hour = map.hour === '24' ? '00' : map.hour;
    const msPart = pad3(((epochMs % 1000) + 1000) % 1000);
    const offsetRaw = map.timeZoneName || 'GMT';
    const isoOffset = formatOffsetToIso(offsetRaw);

    const formatted = `${map.year}-${map.month}-${map.day} ${hour}:${map.minute}:${map.second}`;
    const isoLocal = `${map.year}-${map.month}-${map.day}T${hour}:${map.minute}:${map.second}.${msPart}${isoOffset}`;

    return {
      timeZone,
      weekday: map.weekday || '',
      formatted,
      isoLocal,
      offset: offsetRaw
    };
  });
}

function formatOffsetToIso(offsetText) {
  if (!offsetText || offsetText === 'GMT' || offsetText === 'UTC') {
    return 'Z';
  }
  const m = offsetText.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/i);
  if (!m) return 'Z';
  const sign = m[1];
  const hh = m[2].padStart(2, '0');
  const mm = (m[3] || '00').padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

function getZonedWallComponents(epochMs, timeZone) {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const map = {};
  for (const p of fmt.formatToParts(new Date(epochMs))) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) === 24 ? 0 : Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second)
  };
}

/**
 * Build exact Unix epoch seconds & milliseconds from calendar date/time in any IANA timezone.
 */
export function buildEpochFromDateTime({
  year,
  month,
  day,
  hour = 0,
  minute = 0,
  second = 0,
  millisecond = 0,
  timeZone = 'UTC'
}) {
  const y = Number(year);
  const mo = Number(month);
  const d = Number(day);
  const h = Number(hour);
  const mi = Number(minute);
  const s = Number(second);
  const ms = Number(millisecond);

  if (![y, mo, d, h, mi, s, ms].every(Number.isInteger)) {
    return { ok: false, error: 'All date and time fields must be valid integers.' };
  }
  if (mo < 1 || mo > 12) return { ok: false, error: 'Month must be between 1 and 12.' };
  if (d < 1 || d > 31) return { ok: false, error: 'Day must be between 1 and 31.' };
  if (h < 0 || h > 23) return { ok: false, error: 'Hour must be between 0 and 23.' };
  if (mi < 0 || mi > 59) return { ok: false, error: 'Minute must be between 0 and 59.' };
  if (s < 0 || s > 59) return { ok: false, error: 'Second must be between 0 and 59.' };
  if (ms < 0 || ms > 999) return { ok: false, error: 'Millisecond must be between 0 and 999.' };

  // Validate calendar date rollover (e.g., reject Feb 30)
  const utcCheck = new Date(Date.UTC(y, mo - 1, d, h, mi, s, ms));
  if (
    utcCheck.getUTCFullYear() !== y ||
    utcCheck.getUTCMonth() !== mo - 1 ||
    utcCheck.getUTCDate() !== d
  ) {
    return { ok: false, error: `Invalid calendar date: ${y}-${pad2(mo)}-${pad2(d)}.` };
  }

  // Validate IANA timezone
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
  } catch {
    return { ok: false, error: `Invalid IANA timezone: "${timeZone}".` };
  }

  const desiredWallMs = Date.UTC(y, mo - 1, d, h, mi, s, 0);
  if (timeZone === 'UTC') {
    const exactMs = desiredWallMs + ms;
    return {
      ok: true,
      error: null,
      epochSeconds: Math.floor(exactMs / 1000),
      epochMilliseconds: exactMs,
      isoUtc: new Date(exactMs).toISOString(),
      timeZone
    };
  }

  // Iteratively resolve timezone offset (handles DST transitions accurately)
  let guessMs = desiredWallMs;
  for (let i = 0; i < 3; i++) {
    const wall = getZonedWallComponents(guessMs, timeZone);
    const observedWallMs = Date.UTC(
      wall.year,
      wall.month - 1,
      wall.day,
      wall.hour,
      wall.minute,
      wall.second,
      0
    );
    const delta = desiredWallMs - observedWallMs;
    if (delta === 0) break;
    guessMs += delta;
  }

  const exactMs = guessMs + ms;
  return {
    ok: true,
    error: null,
    epochSeconds: Math.floor(exactMs / 1000),
    epochMilliseconds: exactMs,
    isoUtc: new Date(exactMs).toISOString(),
    timeZone
  };
}
