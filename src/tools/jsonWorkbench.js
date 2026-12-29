/**
 * JSON Formatter, Validator, Minifier, and Key-by-Key Recursive Diff Engine.
 * 100% pure JavaScript, zero dependencies.
 */

const textEncoder = new TextEncoder();

export function getByteSize(str) {
  return textEncoder.encode(str || '').length;
}

/**
 * Validate a JSON string and return parsed value or structured line/column error info.
 */
export function validateJson(input) {
  if (typeof input !== 'string' || !input.trim()) {
    return {
      valid: false,
      value: null,
      error: {
        message: 'Input is empty. Paste valid JSON to validate.',
        line: 1,
        column: 1,
        position: 0
      }
    };
  }

  try {
    const value = JSON.parse(input);
    return {
      valid: true,
      value,
      error: null
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const loc = extractErrorLocation(input, message);
    return {
      valid: false,
      value: null,
      error: {
        message,
        ...loc
      }
    };
  }
}

function extractErrorLocation(input, message) {
  // V8 / Node / Chrome: "... at position 42" or "(line 3 column 12)"
  const lineColMatch = message.match(/line\s+(\d+)\s+column\s+(\d+)/i);
  if (lineColMatch) {
    const line = Number(lineColMatch[1]);
    const column = Number(lineColMatch[2]);
    return { line, column, position: null, snippet: buildLineSnippet(input, line) };
  }

  const posMatch = message.match(/position\s+(\d+)/i);
  if (posMatch) {
    const position = Number(posMatch[1]);
    const { line, column } = positionToLineColumn(input, position);
    return { line, column, position, snippet: buildLineSnippet(input, line) };
  }

  return { line: null, column: null, position: null, snippet: '' };
}

function positionToLineColumn(text, position) {
  const safePos = Math.max(0, Math.min(position, text.length));
  let line = 1;
  let column = 1;
  for (let i = 0; i < safePos; i++) {
    if (text[i] === '\n') {
      line++;
      column = 1;
    } else {
      column++;
    }
  }
  return { line, column };
}

function buildLineSnippet(text, lineNumber) {
  if (!lineNumber || lineNumber < 1) return '';
  const lines = text.split(/\r?\n/);
  const idx = lineNumber - 1;
  if (idx >= lines.length) return '';
  return lines[idx];
}

/**
 * Recursively sort object keys alphabetically while preserving array order.
 */
export function sortObjectKeysDeep(value) {
  if (Array.isArray(value)) {
    return value.map(sortObjectKeysDeep);
  }
  if (value !== null && typeof value === 'object') {
    const sorted = {};
    for (const key of Object.keys(value).sort((a, b) => a.localeCompare(b))) {
      sorted[key] = sortObjectKeysDeep(value[key]);
    }
    return sorted;
  }
  return value;
}

/**
 * Format / prettify a JSON string with configurable indentation and optional key sorting.
 */
export function formatJson(input, { indent = 2, sortKeys = false } = {}) {
  const check = validateJson(input);
  if (!check.valid) {
    return { ok: false, output: '', error: check.error, stats: null };
  }

  const target = sortKeys ? sortObjectKeysDeep(check.value) : check.value;
  const spacer = indent === 'tab' ? '\t' : Number(indent) || 2;
  const output = JSON.stringify(target, null, spacer);

  return {
    ok: true,
    output,
    error: null,
    stats: {
      originalBytes: getByteSize(input),
      outputBytes: getByteSize(output),
      lines: output.split('\n').length,
      rootType: describeJsonType(check.value)
    }
  };
}

/**
 * Minify a JSON string and compute byte savings.
 */
export function minifyJson(input) {
  const check = validateJson(input);
  if (!check.valid) {
    return { ok: false, output: '', error: check.error, stats: null };
  }

  const output = JSON.stringify(check.value);
  const originalBytes = getByteSize(input);
  const outputBytes = getByteSize(output);
  const savedBytes = Math.max(0, originalBytes - outputBytes);
  const savedPercent = originalBytes > 0 ? Number(((savedBytes / originalBytes) * 100).toFixed(1)) : 0;

  return {
    ok: true,
    output,
    error: null,
    stats: {
      originalBytes,
      outputBytes,
      savedBytes,
      savedPercent
    }
  };
}

function describeJsonType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

function formatChildPath(parentPath, key, isArrayIndex = false) {
  if (isArrayIndex) {
    return `${parentPath}[${key}]`;
  }
  if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(key)) {
    return `${parentPath}.${key}`;
  }
  return `${parentPath}[${JSON.stringify(key)}]`;
}

/**
 * Perform a recursive key-by-key diff between two JSON strings or values.
 */
export function diffJson(leftInput, rightInput) {
  let leftVal = leftInput;
  let rightVal = rightInput;

  if (typeof leftInput === 'string') {
    const parsedLeft = validateJson(leftInput);
    if (!parsedLeft.valid) {
      return { ok: false, side: 'left', error: parsedLeft.error, diffs: [], summary: null };
    }
    leftVal = parsedLeft.value;
  }

  if (typeof rightInput === 'string') {
    const parsedRight = validateJson(rightInput);
    if (!parsedRight.valid) {
      return { ok: false, side: 'right', error: parsedRight.error, diffs: [], summary: null };
    }
    rightVal = parsedRight.value;
  }

  const diffs = [];
  walkDiff(leftVal, rightVal, '$', diffs);

  const summary = {
    total: diffs.length,
    added: diffs.filter((d) => d.type === 'added').length,
    removed: diffs.filter((d) => d.type === 'removed').length,
    changed: diffs.filter((d) => d.type === 'changed').length,
    type_changed: diffs.filter((d) => d.type === 'type_changed').length,
    identical: diffs.length === 0
  };

  return { ok: true, error: null, diffs, summary };
}

function walkDiff(left, right, path, diffs) {
  if (Object.is(left, right)) return;

  const leftType = describeJsonType(left);
  const rightType = describeJsonType(right);

  if (leftType !== rightType) {
    diffs.push({ path, type: 'type_changed', before: left, after: right });
    return;
  }

  if (leftType === 'array') {
    const maxLen = Math.max(left.length, right.length);
    for (let i = 0; i < maxLen; i++) {
      const itemPath = formatChildPath(path, i, true);
      if (i >= left.length) {
        diffs.push({ path: itemPath, type: 'added', before: undefined, after: right[i] });
      } else if (i >= right.length) {
        diffs.push({ path: itemPath, type: 'removed', before: left[i], after: undefined });
      } else {
        walkDiff(left[i], right[i], itemPath, diffs);
      }
    }
    return;
  }

  if (leftType === 'object') {
    const keys = Array.from(new Set([...Object.keys(left), ...Object.keys(right)])).sort((a, b) =>
      a.localeCompare(b)
    );
    for (const key of keys) {
      const childPath = formatChildPath(path, key, false);
      const inLeft = Object.prototype.hasOwnProperty.call(left, key);
      const inRight = Object.prototype.hasOwnProperty.call(right, key);

      if (!inLeft && inRight) {
        diffs.push({ path: childPath, type: 'added', before: undefined, after: right[key] });
      } else if (inLeft && !inRight) {
        diffs.push({ path: childPath, type: 'removed', before: left[key], after: undefined });
      } else {
        walkDiff(left[key], right[key], childPath, diffs);
      }
    }
    return;
  }

  diffs.push({ path, type: 'changed', before: left, after: right });
}
