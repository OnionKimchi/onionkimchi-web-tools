/**
 * Deterministic SQL Formatter & Offline Safety Linter.
 * 100% pure JavaScript, zero external dependencies.
 */

const SQL_KEYWORDS = new Set([
  'SELECT', 'DISTINCT', 'ALL', 'FROM', 'WHERE', 'AND', 'OR', 'NOT',
  'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS', 'NATURAL', 'JOIN', 'ON', 'USING',
  'GROUP', 'BY', 'HAVING', 'ORDER', 'ASC', 'DESC', 'NULLS', 'FIRST', 'LAST',
  'LIMIT', 'OFFSET', 'FETCH', 'NEXT', 'ROWS', 'ONLY',
  'UNION', 'INTERSECT', 'EXCEPT',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'ALTER', 'DROP', 'TRUNCATE', 'TABLE', 'VIEW', 'INDEX', 'DATABASE', 'SCHEMA',
  'TEMPORARY', 'TEMP', 'IF', 'EXISTS', 'REPLACE',
  'AS', 'IN', 'IS', 'NULL', 'TRUE', 'FALSE', 'LIKE', 'ILIKE', 'BETWEEN', 'SIMILAR', 'TO',
  'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'WITH', 'RECURSIVE', 'RETURNING', 'OVER', 'PARTITION', 'WINDOW',
  'PRIMARY', 'FOREIGN', 'KEY', 'REFERENCES', 'UNIQUE', 'CHECK', 'DEFAULT', 'CONSTRAINT',
  'ADD', 'COLUMN', 'RENAME', 'CASCADE', 'RESTRICT',
  'CAST', 'COALESCE', 'NULLIF', 'COUNT', 'SUM', 'AVG', 'MIN', 'MAX',
  'BEGIN', 'COMMIT', 'ROLLBACK', 'TRANSACTION', 'EXPLAIN', 'ANALYZE'
]);

const MAJOR_CLAUSES_MULTI = [
  ['LEFT', 'OUTER', 'JOIN'],
  ['RIGHT', 'OUTER', 'JOIN'],
  ['FULL', 'OUTER', 'JOIN'],
  ['INNER', 'JOIN'],
  ['LEFT', 'JOIN'],
  ['RIGHT', 'JOIN'],
  ['FULL', 'JOIN'],
  ['CROSS', 'JOIN'],
  ['NATURAL', 'JOIN'],
  ['GROUP', 'BY'],
  ['ORDER', 'BY'],
  ['UNION', 'ALL'],
  ['INSERT', 'INTO'],
  ['DELETE', 'FROM'],
  ['TRUNCATE', 'TABLE'],
  ['DROP', 'TABLE'],
  ['DROP', 'DATABASE'],
  ['CREATE', 'TABLE'],
  ['ALTER', 'TABLE']
];

const NEWLINE_BEFORE_CLAUSES = new Set([
  'SELECT',
  'FROM',
  'WHERE',
  'JOIN',
  'INNER JOIN',
  'LEFT JOIN',
  'RIGHT JOIN',
  'FULL JOIN',
  'CROSS JOIN',
  'NATURAL JOIN',
  'LEFT OUTER JOIN',
  'RIGHT OUTER JOIN',
  'FULL OUTER JOIN',
  'GROUP BY',
  'HAVING',
  'ORDER BY',
  'LIMIT',
  'OFFSET',
  'FETCH',
  'UNION',
  'UNION ALL',
  'INTERSECT',
  'EXCEPT',
  'SET',
  'VALUES',
  'RETURNING',
  'WITH'
]);

const INDENTED_SUBCLAUSES = new Set(['AND', 'OR', 'ON']);

const NO_SPACE_BEFORE = new Set([',', ';', ')', '.']);
const NO_SPACE_AFTER = new Set(['(', '.']);

/**
 * Tokenize SQL while preserving strings, quoted identifiers, and comments verbatim.
 */
export function tokenizeSql(input) {
  const sql = String(input ?? '');
  const tokens = [];
  let i = 0;
  const len = sql.length;

  while (i < len) {
    const ch = sql[i];

    // Whitespace
    if (/\s/.test(ch)) {
      let start = i;
      while (i < len && /\s/.test(sql[i])) i++;
      tokens.push({ type: 'whitespace', value: sql.slice(start, i) });
      continue;
    }

    // Line comment --
    if (ch === '-' && sql[i + 1] === '-') {
      let start = i;
      i += 2;
      while (i < len && sql[i] !== '\n') i++;
      tokens.push({ type: 'comment', value: sql.slice(start, i).trimEnd() });
      continue;
    }

    // Block comment /* ... */
    if (ch === '/' && sql[i + 1] === '*') {
      let start = i;
      i += 2;
      while (i < len && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      if (i < len) i += 2;
      tokens.push({ type: 'comment', value: sql.slice(start, i) });
      continue;
    }

    // Single-quoted string literal
    if (ch === "'") {
      let start = i;
      i++;
      while (i < len) {
        if (sql[i] === "'" && sql[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (sql[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (sql[i] === "'") {
          i++;
          break;
        }
        i++;
      }
      tokens.push({ type: 'string', value: sql.slice(start, i) });
      continue;
    }

    // Double-quoted or backtick identifier
    if (ch === '"' || ch === '`') {
      const quote = ch;
      let start = i;
      i++;
      while (i < len) {
        if (sql[i] === quote && sql[i + 1] === quote) {
          i += 2;
          continue;
        }
        if (sql[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      tokens.push({ type: 'identifier', value: sql.slice(start, i) });
      continue;
    }

    // Template interpolation ${...}
    if (ch === '$' && sql[i + 1] === '{') {
      let start = i;
      i += 2;
      while (i < len && sql[i] !== '}') i++;
      if (i < len) i++;
      tokens.push({ type: 'template', value: sql.slice(start, i) });
      continue;
    }

    // Numbers
    if (/\d/.test(ch)) {
      let start = i;
      while (i < len && /[\d._]/.test(sql[i])) i++;
      tokens.push({ type: 'number', value: sql.slice(start, i) });
      continue;
    }

    // Words / keywords / identifiers
    if (/[A-Za-z_@$]/.test(ch)) {
      let start = i;
      while (i < len && /[A-Za-z0-9_@$]/.test(sql[i])) i++;
      const word = sql.slice(start, i);
      const upper = word.toUpperCase();
      tokens.push({
        type: SQL_KEYWORDS.has(upper) ? 'keyword' : 'word',
        value: word,
        upper
      });
      continue;
    }

    // Multi-char operators
    const two = sql.slice(i, i + 2);
    if (['<>', '!=', '<=', '>=', '||', '::', '->', '->>'].includes(two)) {
      tokens.push({ type: 'operator', value: two });
      i += 2;
      continue;
    }

    // Single-char punctuation / operators
    if ('(),;.'.includes(ch)) {
      tokens.push({ type: 'punctuation', value: ch });
      i++;
      continue;
    }

    tokens.push({ type: 'operator', value: ch });
    i++;
  }

  return tokens;
}

function applyKeywordCase(word, keywordCase) {
  if (keywordCase === 'lower') return word.toLowerCase();
  if (keywordCase === 'preserve') return word;
  return word.toUpperCase();
}

function collapseCompoundClauses(nonWsTokens) {
  const out = [];
  let i = 0;

  while (i < nonWsTokens.length) {
    let matched = null;
    if (nonWsTokens[i].type === 'keyword') {
      for (const pattern of MAJOR_CLAUSES_MULTI) {
        if (i + pattern.length <= nonWsTokens.length) {
          let ok = true;
          for (let k = 0; k < pattern.length; k++) {
            const t = nonWsTokens[i + k];
            if (t.type !== 'keyword' || t.upper !== pattern[k]) {
              ok = false;
              break;
            }
          }
          if (ok) {
            matched = {
              type: 'keyword',
              value: nonWsTokens
                .slice(i, i + pattern.length)
                .map((t) => t.value)
                .join(' '),
              upper: pattern.join(' ')
            };
            i += pattern.length;
            break;
          }
        }
      }
    }

    if (matched) {
      out.push(matched);
    } else {
      out.push(nonWsTokens[i]);
      i++;
    }
  }

  return out;
}

function splitStatements(tokens) {
  const statements = [];
  let current = [];
  let parenDepth = 0;

  for (const t of tokens) {
    if (t.type === 'whitespace') continue;
    if (t.type === 'punctuation' && t.value === '(') parenDepth++;
    if (t.type === 'punctuation' && t.value === ')') parenDepth = Math.max(0, parenDepth - 1);

    if (t.type === 'punctuation' && t.value === ';' && parenDepth === 0) {
      if (current.length > 0) {
        statements.push(current);
        current = [];
      }
      continue;
    }
    current.push(t);
  }
  if (current.length > 0) {
    statements.push(current);
  }
  return statements;
}

/**
 * Deterministically format one or more SQL statements.
 */
export function formatSql(input, { keywordCase = 'upper', indent = '  ' } = {}) {
  if (typeof input !== 'string' || !input.trim()) {
    return {
      ok: false,
      formatted: '',
      statementCount: 0,
      error: 'Input is empty. Paste a SQL query to format.'
    };
  }

  const unit = indent === 'tab' ? '\t' : indent === '4' ? '    ' : indent === '2' ? '  ' : String(indent || '  ');
  const rawTokens = tokenizeSql(input);
  const statements = splitStatements(rawTokens);

  const formattedStatements = statements.map((stmtTokens) =>
    formatSingleStatement(collapseCompoundClauses(stmtTokens), keywordCase, unit)
  );

  // Preserve trailing semicolon if input had semicolons or multiple statements
  const hasSemicolon = rawTokens.some((t) => t.type === 'punctuation' && t.value === ';');
  const formatted =
    formattedStatements.length > 1 || hasSemicolon
      ? formattedStatements.map((s) => `${s};`).join('\n\n')
      : formattedStatements[0] || '';

  return {
    ok: true,
    formatted,
    statementCount: formattedStatements.length,
    error: null
  };
}

function formatSingleStatement(tokens, keywordCase, indentUnit) {
  const lines = [];
  let currentLine = '';
  let parenDepth = 0;
  let activeClause = '';
  let prevToken = null;

  const flushLine = () => {
    const trimmed = currentLine.trimEnd();
    if (trimmed.length > 0) {
      lines.push(trimmed);
    }
    currentLine = '';
  };

  const startIndentedLine = (level) => {
    flushLine();
    currentLine = indentUnit.repeat(Math.max(0, level));
  };

  for (let idx = 0; idx < tokens.length; idx++) {
    const token = tokens[idx];
    const nextToken = tokens[idx + 1] || null;

    if (token.type === 'comment') {
      if (currentLine.trim().length > 0) {
        currentLine += ` ${token.value}`;
        flushLine();
      } else {
        lines.push(`${indentUnit.repeat(parenDepth)}${token.value}`);
      }
      prevToken = token;
      continue;
    }

    const displayVal = token.type === 'keyword' ? applyKeywordCase(token.value, keywordCase) : token.value;

    // Handle major clauses at current paren depth
    if (token.type === 'keyword' && NEWLINE_BEFORE_CLAUSES.has(token.upper)) {
      activeClause = token.upper;
      if (lines.length > 0 || currentLine.trim().length > 0) {
        startIndentedLine(parenDepth);
      } else {
        currentLine = indentUnit.repeat(parenDepth);
      }
      currentLine += displayVal;

      // Put SELECT column list on indented lines if there are multiple columns
      if (token.upper === 'SELECT' && nextToken && nextToken.upper !== 'DISTINCT') {
        startIndentedLine(parenDepth + 1);
      } else if (token.upper === 'SET') {
        startIndentedLine(parenDepth + 1);
      }
      prevToken = token;
      continue;
    }

    // Handle DISTINCT right after SELECT
    if (token.type === 'keyword' && token.upper === 'DISTINCT' && activeClause === 'SELECT') {
      currentLine += ` ${displayVal}`;
      startIndentedLine(parenDepth + 1);
      prevToken = token;
      continue;
    }

    // Handle AND / OR / ON inside WHERE, HAVING, JOIN
    if (
      token.type === 'keyword' &&
      INDENTED_SUBCLAUSES.has(token.upper) &&
      (activeClause === 'WHERE' ||
        activeClause === 'HAVING' ||
        activeClause.includes('JOIN'))
    ) {
      startIndentedLine(parenDepth + 1);
      currentLine += displayVal;
      prevToken = token;
      continue;
    }

    // Handle commas inside SELECT / SET / GROUP BY / ORDER BY at top level of clause
    if (token.type === 'punctuation' && token.value === ',') {
      currentLine += ',';
      if (
        parenDepth === 0 &&
        (activeClause === 'SELECT' || activeClause === 'SET')
      ) {
        startIndentedLine(parenDepth + 1);
      }
      prevToken = token;
      continue;
    }

    if (token.type === 'punctuation' && token.value === '(') {
      const isFunctionCall =
        prevToken &&
        (prevToken.type === 'word' ||
          (prevToken.type === 'keyword' &&
            ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COALESCE', 'CAST', 'NULLIF'].includes(prevToken.upper)));
      if (currentLine.trim().length > 0 && !isFunctionCall && !NO_SPACE_AFTER.has(prevToken?.value)) {
        currentLine += ' ';
      }
      currentLine += '(';
      parenDepth++;
      prevToken = token;
      continue;
    }

    if (token.type === 'punctuation' && token.value === ')') {
      parenDepth = Math.max(0, parenDepth - 1);
      if (nextToken === null || currentLine.trim().length === 0) {
        currentLine = currentLine.trimEnd() + ')';
      } else {
        currentLine += ')';
      }
      prevToken = token;
      continue;
    }

    // General spacing
    const needsSpace =
      currentLine.trim().length > 0 &&
      !NO_SPACE_BEFORE.has(token.value) &&
      !(prevToken && NO_SPACE_AFTER.has(prevToken.value)) &&
      !(prevToken && prevToken.value === '::') &&
      token.value !== '::';

    if (needsSpace) {
      currentLine += ' ';
    }
    currentLine += displayVal;
    prevToken = token;
  }

  flushLine();
  return lines.join('\n');
}

/**
 * Minify SQL into a compact single-line query while preserving string literals.
 */
export function minifySql(input) {
  if (typeof input !== 'string' || !input.trim()) {
    return { ok: false, output: '', error: 'Input is empty.' };
  }
  const tokens = tokenizeSql(input).filter((t) => t.type !== 'whitespace' && t.type !== 'comment');
  let out = '';
  let prev = null;
  for (const t of tokens) {
    const needsSpace =
      out.length > 0 &&
      !NO_SPACE_BEFORE.has(t.value) &&
      !(prev && NO_SPACE_AFTER.has(prev.value)) &&
      !(prev && prev.value === ';');
    if (needsSpace) out += ' ';
    else if (prev && prev.value === ';') out += ' ';
    out += t.value;
    prev = t;
  }
  return { ok: true, output: out.trim(), error: null };
}

/**
 * Offline SQL Safety Linter.
 * Flags high-risk destructive queries and common antipatterns without executing SQL.
 */
export function lintSql(input) {
  const sql = String(input ?? '');
  if (!sql.trim()) {
    return {
      findings: [],
      summary: { total: 0, high: 0, medium: 0, safe: true }
    };
  }

  const rawTokens = tokenizeSql(sql);
  const statements = splitStatements(rawTokens);
  const findings = [];

  statements.forEach((stmt, idx) => {
    const statementIndex = idx + 1;
    const codeTokens = stmt.filter((t) => t.type !== 'comment');
    if (codeTokens.length === 0) return;

    const first = codeTokens[0];
    const second = codeTokens[1];

    // Check top-level WHERE presence (parenDepth === 0)
    let hasTopLevelWhere = false;
    let depth = 0;
    for (const t of codeTokens) {
      if (t.type === 'punctuation' && t.value === '(') depth++;
      else if (t.type === 'punctuation' && t.value === ')') depth = Math.max(0, depth - 1);
      else if (depth === 0 && t.type === 'keyword' && t.upper === 'WHERE') {
        hasTopLevelWhere = true;
        break;
      }
    }

    // 1. DELETE without WHERE
    if (first.type === 'keyword' && first.upper === 'DELETE' && !hasTopLevelWhere) {
      findings.push({
        rule: 'DELETE_WITHOUT_WHERE',
        severity: 'high',
        statementIndex,
        message: 'DELETE statement has no WHERE clause and will remove every row in the table.',
        recommendation: 'Add a restrictive WHERE predicate or run a SELECT preview first.'
      });
    }

    // 2. UPDATE without WHERE
    if (first.type === 'keyword' && first.upper === 'UPDATE' && !hasTopLevelWhere) {
      findings.push({
        rule: 'UPDATE_WITHOUT_WHERE',
        severity: 'high',
        statementIndex,
        message: 'UPDATE statement has no WHERE clause and will overwrite every row in the table.',
        recommendation: 'Add an explicit WHERE filter targeting the intended primary keys.'
      });
    }

    // 3. DROP TABLE / DROP DATABASE
    if (
      first.type === 'keyword' &&
      first.upper === 'DROP' &&
      second &&
      second.type === 'keyword' &&
      (second.upper === 'TABLE' || second.upper === 'DATABASE' || second.upper === 'SCHEMA')
    ) {
      findings.push({
        rule: 'DROP_DESTRUCTIVE',
        severity: 'high',
        statementIndex,
        message: `Destructive DROP ${second.upper} statement permanently removes schema and data.`,
        recommendation: 'Confirm backups and migration review before executing DROP commands.'
      });
    }

    // 4. TRUNCATE
    if (first.type === 'keyword' && first.upper === 'TRUNCATE') {
      findings.push({
        rule: 'TRUNCATE_TABLE',
        severity: 'high',
        statementIndex,
        message: 'TRUNCATE immediately empties the table and often bypasses row-level triggers or rollback logs.',
        recommendation: 'Verify environment (staging vs production) and backup state before truncating.'
      });
    }

    // 5. SELECT * (ignoring COUNT(*))
    for (let i = 0; i < codeTokens.length; i++) {
      const t = codeTokens[i];
      if (t.type === 'keyword' && t.upper === 'SELECT') {
        let localDepth = 0;
        for (let j = i + 1; j < codeTokens.length; j++) {
          const cur = codeTokens[j];
          if (cur.type === 'punctuation' && cur.value === '(') localDepth++;
          else if (cur.type === 'punctuation' && cur.value === ')') {
            if (localDepth === 0) break;
            localDepth--;
          } else if (
            localDepth === 0 &&
            cur.type === 'keyword' &&
            (cur.upper === 'FROM' || cur.upper === 'WHERE' || cur.upper === 'UNION')
          ) {
            break;
          } else if (localDepth === 0 && cur.type === 'operator' && cur.value === '*') {
            findings.push({
              rule: 'SELECT_STAR',
              severity: 'medium',
              statementIndex,
              message: 'SELECT * fetches all columns, increasing I/O and risking silent breakage on schema changes.',
              recommendation: 'Explicitly enumerate only the columns required by your query.'
            });
            break;
          }
        }
      }
    }

    // 6. Unparameterized string concatenation / template interpolation
    let flaggedConcat = false;
    for (let i = 0; i < codeTokens.length; i++) {
      const cur = codeTokens[i];
      const prev = codeTokens[i - 1];
      const next = codeTokens[i + 1];

      // Template interpolation ${var} or string containing ${var} or %s
      if (cur.type === 'template') {
        flaggedConcat = true;
        break;
      }
      if (cur.type === 'string' && (/\$\{[^}]+\}/.test(cur.value) || /%[sd]/.test(cur.value))) {
        flaggedConcat = true;
        break;
      }
      // String concatenation with + or || involving a literal and an identifier/variable
      if (
        cur.type === 'operator' &&
        (cur.value === '+' || cur.value === '||') &&
        prev &&
        next &&
        ((prev.type === 'string' && (next.type === 'word' || next.type === 'identifier')) ||
          ((prev.type === 'word' || prev.type === 'identifier') && next.type === 'string'))
      ) {
        flaggedConcat = true;
        break;
      }
    }

    if (flaggedConcat) {
      findings.push({
        rule: 'UNPARAMETERIZED_CONCAT',
        severity: 'high',
        statementIndex,
        message: 'Potential unparameterized string concatenation or interpolation detected (SQL injection risk).',
        recommendation: 'Use bound query parameters (e.g., $1, ?, or :param) instead of concatenating strings.'
      });
    }
  });

  const high = findings.filter((f) => f.severity === 'high').length;
  const medium = findings.filter((f) => f.severity === 'medium').length;

  return {
    findings,
    summary: {
      total: findings.length,
      high,
      medium,
      safe: findings.length === 0
    }
  };
}
