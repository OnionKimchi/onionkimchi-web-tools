/**
 * Live JavaScript Regex Tester (Match Groups + Flag Explainer)
 * & CSPRNG Bulk UUID v4 / Secure Password Generator.
 * 100% pure JavaScript, zero dependencies.
 */

export const REGEX_FLAG_INFO = {
  g: { name: 'Global', description: 'Find all matches rather than stopping after the first match.' },
  i: { name: 'Ignore Case', description: 'Case-insensitive matching (A matches a).' },
  m: { name: 'Multiline', description: '^ and $ match the start and end of each line.' },
  s: { name: 'DotAll', description: 'Allows . to match newline characters (\\n).' },
  u: { name: 'Unicode', description: 'Treats pattern as a sequence of Unicode code points.' },
  d: { name: 'Indices', description: 'Generates start/end index positions for matched substrings.' },
  y: { name: 'Sticky', description: 'Matches only from the exact lastIndex position.' }
};

const CHARSETS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/'
};

const AMBIGUOUS_RE = /[0O1lI|`'"]/g;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Explain and validate JavaScript RegExp flags.
 */
export function explainRegexFlags(flags = '') {
  const seen = new Set();
  const validFlags = [];
  const invalidFlags = [];

  for (const ch of String(flags)) {
    if (seen.has(ch)) continue;
    seen.add(ch);
    if (Object.prototype.hasOwnProperty.call(REGEX_FLAG_INFO, ch)) {
      validFlags.push(ch);
    } else {
      invalidFlags.push(ch);
    }
  }

  return {
    valid: invalidFlags.length === 0,
    flags: validFlags.join(''),
    invalidFlags,
    descriptions: validFlags.map((flag) => ({
      flag,
      ...REGEX_FLAG_INFO[flag]
    }))
  };
}

/**
 * Run a regular expression against text and return matches, capture groups,
 * named groups, flag details, and XSS-safe highlighted HTML.
 */
export function testRegex(pattern, flags = 'g', text = '', { maxMatches = 1000 } = {}) {
  const flagDetails = explainRegexFlags(flags);
  if (!flagDetails.valid) {
    return {
      valid: false,
      error: `Invalid regex flag(s): ${flagDetails.invalidFlags.join(', ')}`,
      pattern,
      flags: flagDetails.flags,
      flagDetails,
      matchCount: 0,
      truncated: false,
      matches: [],
      highlightedHtml: escapeHtml(text)
    };
  }

  if (pattern === '') {
    return {
      valid: true,
      error: null,
      pattern,
      flags: flagDetails.flags,
      flagDetails,
      matchCount: 0,
      truncated: false,
      matches: [],
      highlightedHtml: escapeHtml(text)
    };
  }

  let regex;
  try {
    regex = new RegExp(pattern, flagDetails.flags);
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : String(err),
      pattern,
      flags: flagDetails.flags,
      flagDetails,
      matchCount: 0,
      truncated: false,
      matches: [],
      highlightedHtml: escapeHtml(text)
    };
  }

  const input = String(text ?? '');
  const matches = [];
  let truncated = false;

  if (regex.global || regex.sticky) {
    let m;
    while ((m = regex.exec(input)) !== null) {
      if (matches.length >= maxMatches) {
        truncated = true;
        break;
      }
      matches.push(formatMatchRecord(m));
      if (m[0].length === 0) {
        if (regex.lastIndex >= input.length) break;
        regex.lastIndex += 1;
      }
    }
  } else {
    const m = regex.exec(input);
    if (m) matches.push(formatMatchRecord(m));
  }

  return {
    valid: true,
    error: null,
    pattern,
    flags: flagDetails.flags,
    flagDetails,
    matchCount: matches.length,
    truncated,
    matches,
    highlightedHtml: buildHighlightedHtml(input, matches)
  };
}

function formatMatchRecord(m) {
  return {
    index: m.index,
    end: m.index + m[0].length,
    match: m[0],
    groups: m.slice(1).map((g) => (g === undefined ? null : g)),
    namedGroups: m.groups ? { ...m.groups } : null
  };
}

function buildHighlightedHtml(text, matches) {
  if (!matches.length) return escapeHtml(text);
  let out = '';
  let cursor = 0;

  for (const item of matches) {
    if (item.index < cursor) continue;
    out += escapeHtml(text.slice(cursor, item.index));
    const hitText = text.slice(item.index, item.end);
    if (hitText.length > 0) {
      out += `<mark class="regex-hit">${escapeHtml(hitText)}</mark>`;
    }
    cursor = item.end;
  }
  out += escapeHtml(text.slice(cursor));
  return out;
}

/**
 * Generate cryptographically secure RFC 4122 UUID v4 strings.
 */
export function generateUuids({ count = 5, uppercase = false, hyphens = true, format = 'plain' } = {}) {
  const safeCount = Number(count);
  if (!Number.isInteger(safeCount) || safeCount < 1 || safeCount > 1000) {
    throw new Error('UUID count must be an integer between 1 and 1000.');
  }

  const results = [];
  for (let i = 0; i < safeCount; i++) {
    let id = generateSingleUuidV4();
    if (!hyphens) id = id.replace(/-/g, '');
    if (uppercase) id = id.toUpperCase();
    if (format === 'braces') id = `{${id}}`;
    else if (format === 'urn') id = `urn:uuid:${id}`;
    results.push(id);
  }
  return results;
}

function generateSingleUuidV4() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // Version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // Variant 10xx
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Unbiased CSPRNG integer in [0, maxExclusive).
 */
function randomInt(maxExclusive) {
  if (maxExclusive <= 1) return 0;
  const maxUint32 = 0xffffffff;
  const limit = maxUint32 - ((maxUint32 + 1) % maxExclusive);
  const buf = new Uint32Array(1);
  let val;
  do {
    globalThis.crypto.getRandomValues(buf);
    val = buf[0];
  } while (val > limit);
  return val % maxExclusive;
}

export function estimatePasswordEntropy(length, charsetSize) {
  if (length <= 0 || charsetSize <= 1) return 0;
  return Number((length * Math.log2(charsetSize)).toFixed(1));
}

export function classifyPasswordStrength(entropyBits) {
  if (entropyBits < 45) return 'Weak';
  if (entropyBits < 65) return 'Fair';
  if (entropyBits < 95) return 'Strong';
  return 'Very Strong';
}

/**
 * Generate cryptographically secure random passwords with guaranteed class inclusion.
 */
export function generatePasswords({
  count = 5,
  length = 20,
  uppercase = true,
  lowercase = true,
  numbers = true,
  symbols = true,
  excludeAmbiguous = false
} = {}) {
  const safeCount = Number(count);
  const safeLength = Number(length);

  if (!Number.isInteger(safeCount) || safeCount < 1 || safeCount > 100) {
    throw new Error('Password count must be between 1 and 100.');
  }
  if (!Number.isInteger(safeLength) || safeLength < 6 || safeLength > 128) {
    throw new Error('Password length must be between 6 and 128.');
  }

  const activePools = [];
  if (uppercase) activePools.push(CHARSETS.uppercase);
  if (lowercase) activePools.push(CHARSETS.lowercase);
  if (numbers) activePools.push(CHARSETS.numbers);
  if (symbols) activePools.push(CHARSETS.symbols);

  if (activePools.length === 0) {
    throw new Error('Select at least one character set.');
  }

  const filteredPools = activePools
    .map((pool) => (excludeAmbiguous ? pool.replace(AMBIGUOUS_RE, '') : pool))
    .filter((pool) => pool.length > 0);

  if (filteredPools.length === 0) {
    throw new Error('No characters remain after excluding ambiguous characters.');
  }

  const combined = Array.from(new Set(filteredPools.join('').split(''))).join('');
  const passwords = [];

  for (let i = 0; i < safeCount; i++) {
    const chars = [];
    // Guarantee at least one character from each enabled pool
    for (const pool of filteredPools) {
      if (chars.length < safeLength) {
        chars.push(pool[randomInt(pool.length)]);
      }
    }
    while (chars.length < safeLength) {
      chars.push(combined[randomInt(combined.length)]);
    }
    // Fisher-Yates shuffle using CSPRNG
    for (let j = chars.length - 1; j > 0; j--) {
      const k = randomInt(j + 1);
      [chars[j], chars[k]] = [chars[k], chars[j]];
    }
    passwords.push(chars.join(''));
  }

  const entropyBits = estimatePasswordEntropy(safeLength, combined.length);
  return {
    passwords,
    length: safeLength,
    charsetSize: combined.length,
    entropyBits,
    strength: classifyPasswordStrength(entropyBits)
  };
}
