/**
 * RFC 4180 CSV <-> JSON Converter & OWASP Excel Formula-Injection Sanitizer.
 * 100% pure JavaScript, zero dependencies, runs identically in browsers and Node.js.
 */

export const UTF8_BOM = '\uFEFF';
const FORMULA_TRIGGER_RE = /^[\s]*[=+\-@\t\r]/;
const CANDIDATE_DELIMITERS = [',', ';', '\t', '|'];

/**
 * Strip a leading UTF-8 BOM if present.
 */
export function stripUtf8Bom(text) {
  if (typeof text !== 'string') return '';
  return text.startsWith(UTF8_BOM) ? text.slice(1) : text;
}

/**
 * Detect whether a string cell poses an Excel/Calc formula-injection risk per OWASP guidance.
 * Triggers when the cell starts with =, +, -, @, tab, or carriage return (even after leading whitespace).
 */
export function isFormulaInjectionRisk(value, { allowPlainNumbers = false } = {}) {
  if (value === null || value === undefined) return false;
  const str = String(value);
  if (str.length === 0) return false;
  if (allowPlainNumbers && /^-?\d+(\.\d+)?$/.test(str.trim())) {
    return false;
  }
  return FORMULA_TRIGGER_RE.test(str);
}

/**
 * Neutralize a dangerous spreadsheet formula cell by prefixing a single apostrophe (').
 */
export function sanitizeFormulaCell(value, options = {}) {
  if (value === null || value === undefined) {
    return { value: '', sanitized: false };
  }
  const str = String(value);
  if (isFormulaInjectionRisk(str, options)) {
    return { value: `'${str}`, sanitized: true };
  }
  return { value: str, sanitized: false };
}

/**
 * Auto-detect the most likely CSV delimiter from the first several lines, ignoring quoted text.
 */
export function detectDelimiter(rawText) {
  const text = stripUtf8Bom(rawText || '');
  const sampleLines = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length && sampleLines.length < 10; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '""';
        i++;
      } else {
        inQuotes = !inQuotes;
        current += ch;
      }
    } else if ((ch === '\n' || ch === '\r') && !inQuotes) {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      if (current.trim().length > 0) sampleLines.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0 && sampleLines.length < 10) {
    sampleLines.push(current);
  }

  if (sampleLines.length === 0) return ',';

  let bestDelimiter = ',';
  let bestScore = -1;

  for (const delim of CANDIDATE_DELIMITERS) {
    const counts = sampleLines.map((line) => countUnquotedDelimiter(line, delim));
    const total = counts.reduce((sum, n) => sum + n, 0);
    if (total === 0) continue;

    const first = counts[0];
    const consistentLines = counts.filter((c) => c === first && c > 0).length;
    const score = consistentLines * 100 + total;

    if (score > bestScore) {
      bestScore = score;
      bestDelimiter = delim;
    }
  }

  return bestDelimiter;
}

function countUnquotedDelimiter(line, delim) {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (!inQuotes && ch === delim) {
      count++;
    }
  }
  return count;
}

/**
 * RFC 4180 compliant CSV parser supporting embedded newlines, escaped quotes, and BOM stripping.
 */
export function parseCsv(rawText, { delimiter = 'auto', hasHeader = true } = {}) {
  const cleaned = stripUtf8Bom(rawText ?? '');
  if (!cleaned.trim()) {
    return { rows: [], headers: [], records: [], delimiter: delimiter === 'auto' ? ',' : delimiter };
  }

  const resolvedDelimiter = delimiter === 'auto' ? detectDelimiter(cleaned) : delimiter;
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  let fieldStarted = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];

    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"' && !fieldStarted) {
        inQuotes = true;
        fieldStarted = true;
      } else if (ch === resolvedDelimiter) {
        row.push(field);
        field = '';
        fieldStarted = false;
      } else if (ch === '\r' || ch === '\n') {
        if (ch === '\r' && cleaned[i + 1] === '\n') {
          i++;
        }
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        fieldStarted = false;
      } else {
        field += ch;
        fieldStarted = true;
      }
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed quoted field.');
  }

  if (fieldStarted || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  // Drop trailing completely empty rows created by final newline
  while (rows.length > 0 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0] === '') {
    rows.pop();
  }

  if (rows.length === 0) {
    return { rows: [], headers: [], records: [], delimiter: resolvedDelimiter };
  }

  if (!hasHeader) {
    const colCount = Math.max(...rows.map((r) => r.length));
    const headers = Array.from({ length: colCount }, (_, idx) => `column_${idx + 1}`);
    const records = rows.map((r) => {
      const obj = {};
      headers.forEach((h, idx) => {
        obj[h] = r[idx] ?? '';
      });
      return obj;
    });
    return { rows, headers, records, delimiter: resolvedDelimiter };
  }

  const rawHeaders = rows[0].map((h, idx) => {
    const trimmed = h.trim();
    return trimmed.length > 0 ? trimmed : `column_${idx + 1}`;
  });
  const headers = deduplicateHeaders(rawHeaders);

  const records = rows.slice(1).map((r) => {
    const obj = {};
    headers.forEach((h, idx) => {
      obj[h] = r[idx] ?? '';
    });
    return obj;
  });

  return { rows, headers, records, delimiter: resolvedDelimiter };
}

function deduplicateHeaders(headers) {
  const seen = new Map();
  return headers.map((header) => {
    const count = seen.get(header) || 0;
    seen.set(header, count + 1);
    return count === 0 ? header : `${header}_${count + 1}`;
  });
}

/**
 * Convert CSV text to formatted JSON string + metadata.
 */
export function csvToJson(
  csvText,
  { delimiter = 'auto', hasHeader = true, indent = 2, sanitizeFormulas = false, allowPlainNumbers = false } = {}
) {
  const parsed = parseCsv(csvText, { delimiter, hasHeader });
  let sanitizedCount = 0;
  const sanitizedCells = [];

  const records = parsed.records.map((record, rowIdx) => {
    if (!sanitizeFormulas) return record;
    const cleanRecord = {};
    for (const [key, val] of Object.entries(record)) {
      const res = sanitizeFormulaCell(val, { allowPlainNumbers });
      if (res.sanitized) {
        sanitizedCount++;
        sanitizedCells.push({ row: rowIdx + 1, column: key, original: val, sanitized: res.value });
      }
      cleanRecord[key] = res.value;
    }
    return cleanRecord;
  });

  return {
    json: JSON.stringify(records, null, indent),
    records,
    headers: parsed.headers,
    delimiter: parsed.delimiter,
    rowCount: records.length,
    sanitizedCount,
    sanitizedCells
  };
}

/**
 * Quote a single field according to RFC 4180 rules.
 */
export function escapeCsvField(value, delimiter = ',') {
  const str = value === null || value === undefined ? '' : String(value);
  const needsQuotes =
    str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r');
  if (!needsQuotes) return str;
  return `"${str.replace(/"/g, '""')}"`;
}

/**
 * Convert JSON (string or array/object) to RFC 4180 CSV with optional UTF-8 BOM & OWASP sanitization.
 */
export function jsonToCsv(
  jsonInput,
  {
    delimiter = ',',
    includeBom = false,
    sanitizeFormulas = true,
    allowPlainNumbers = false,
    lineEnding = '\r\n'
  } = {}
) {
  let data = jsonInput;
  if (typeof jsonInput === 'string') {
    const trimmed = jsonInput.trim();
    if (!trimmed) {
      throw new Error('JSON input is empty.');
    }
    data = JSON.parse(trimmed);
  }

  let rowsArray;
  if (Array.isArray(data)) {
    rowsArray = data;
  } else if (data && typeof data === 'object') {
    rowsArray = [data];
  } else {
    throw new Error('JSON input must be an object or an array of objects.');
  }

  if (rowsArray.length === 0) {
    return {
      csv: includeBom ? UTF8_BOM : '',
      headers: [],
      rowCount: 0,
      sanitizedCount: 0,
      sanitizedCells: []
    };
  }

  // Collect union of all keys preserving insertion order
  const headerSet = new Set();
  const normalizedRows = rowsArray.map((item) => {
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      Object.keys(item).forEach((k) => headerSet.add(k));
      return item;
    }
    headerSet.add('value');
    return { value: item };
  });

  const headers = Array.from(headerSet);
  let sanitizedCount = 0;
  const sanitizedCells = [];

  const headerLine = headers
    .map((h) => {
      if (sanitizeFormulas) {
        const res = sanitizeFormulaCell(h, { allowPlainNumbers });
        if (res.sanitized) {
          sanitizedCount++;
          sanitizedCells.push({ row: 0, column: h, original: h, sanitized: res.value });
        }
        return escapeCsvField(res.value, delimiter);
      }
      return escapeCsvField(h, delimiter);
    })
    .join(delimiter);

  const dataLines = normalizedRows.map((record, rowIdx) =>
    headers
      .map((header) => {
        const raw = record[header];
        const stringified =
          raw === null || raw === undefined
            ? ''
            : typeof raw === 'object'
              ? JSON.stringify(raw)
              : String(raw);
        if (sanitizeFormulas) {
          const res = sanitizeFormulaCell(stringified, { allowPlainNumbers });
          if (res.sanitized) {
            sanitizedCount++;
            sanitizedCells.push({
              row: rowIdx + 1,
              column: header,
              original: stringified,
              sanitized: res.value
            });
          }
          return escapeCsvField(res.value, delimiter);
        }
        return escapeCsvField(stringified, delimiter);
      })
      .join(delimiter)
  );

  const body = [headerLine, ...dataLines].join(lineEnding);
  return {
    csv: includeBom ? `${UTF8_BOM}${body}` : body,
    headers,
    rowCount: normalizedRows.length,
    sanitizedCount,
    sanitizedCells
  };
}

/**
 * Sanitize an existing CSV directly (CSV -> Safe Excel CSV) without changing column structure.
 */
export function sanitizeCsvText(
  csvText,
  {
    delimiter = 'auto',
    outputDelimiter = null,
    includeBom = true,
    allowPlainNumbers = false,
    lineEnding = '\r\n'
  } = {}
) {
  const parsed = parseCsv(csvText, { delimiter, hasHeader: false });
  const targetDelimiter = outputDelimiter || parsed.delimiter;
  let sanitizedCount = 0;
  const sanitizedCells = [];

  const safeLines = parsed.rows.map((row, rIdx) =>
    row
      .map((cell, cIdx) => {
        const res = sanitizeFormulaCell(cell, { allowPlainNumbers });
        if (res.sanitized) {
          sanitizedCount++;
          sanitizedCells.push({
            row: rIdx + 1,
            column: `col_${cIdx + 1}`,
            original: cell,
            sanitized: res.value
          });
        }
        return escapeCsvField(res.value, targetDelimiter);
      })
      .join(targetDelimiter)
  );

  const body = safeLines.join(lineEnding);
  return {
    csv: includeBom ? `${UTF8_BOM}${body}` : body,
    delimiter: parsed.delimiter,
    rowCount: parsed.rows.length,
    sanitizedCount,
    sanitizedCells
  };
}
