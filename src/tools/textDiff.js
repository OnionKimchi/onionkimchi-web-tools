/**
 * Line-by-line LCS Text & Code Diff Engine with Unified Diff export.
 * 100% pure JavaScript, zero dependencies.
 */

const MAX_LCS_CELLS = 2_000_000;

export function normalizeLine(line, { ignoreWhitespace = false, ignoreCase = false } = {}) {
  let out = String(line ?? '');
  if (ignoreWhitespace) {
    out = out.trim().replace(/\s+/g, ' ');
  }
  if (ignoreCase) {
    out = out.toLowerCase();
  }
  return out;
}

export function splitLines(text) {
  if (typeof text !== 'string' || text.length === 0) {
    return [];
  }
  return text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
}

/**
 * Compute an LCS-based line-by-line diff between leftText and rightText.
 */
export function diffLines(leftText, rightText, { ignoreWhitespace = false, ignoreCase = false } = {}) {
  const leftLines = splitLines(leftText);
  const rightLines = splitLines(rightText);

  const opts = { ignoreWhitespace, ignoreCase };
  const normLeft = leftLines.map((l) => normalizeLine(l, opts));
  const normRight = rightLines.map((l) => normalizeLine(l, opts));

  // Trim common prefix
  let prefixLen = 0;
  const minLen = Math.min(normLeft.length, normRight.length);
  while (prefixLen < minLen && normLeft[prefixLen] === normRight[prefixLen]) {
    prefixLen++;
  }

  // Trim common suffix
  let suffixLen = 0;
  while (
    suffixLen < normLeft.length - prefixLen &&
    suffixLen < normRight.length - prefixLen &&
    normLeft[normLeft.length - 1 - suffixLen] === normRight[normRight.length - 1 - suffixLen]
  ) {
    suffixLen++;
  }

  const ops = [];

  // Push common prefix
  for (let i = 0; i < prefixLen; i++) {
    ops.push({
      type: 'unchanged',
      line: rightLines[i],
      leftLine: leftLines[i],
      rightLine: rightLines[i],
      leftLineNumber: i + 1,
      rightLineNumber: i + 1
    });
  }

  const midLeftStart = prefixLen;
  const midLeftEnd = leftLines.length - suffixLen;
  const midRightStart = prefixLen;
  const midRightEnd = rightLines.length - suffixLen;

  const m = midLeftEnd - midLeftStart;
  const n = midRightEnd - midRightStart;

  if (m === 0 && n > 0) {
    for (let j = midRightStart; j < midRightEnd; j++) {
      ops.push({
        type: 'added',
        line: rightLines[j],
        leftLineNumber: null,
        rightLineNumber: j + 1
      });
    }
  } else if (n === 0 && m > 0) {
    for (let i = midLeftStart; i < midLeftEnd; i++) {
      ops.push({
        type: 'removed',
        line: leftLines[i],
        leftLineNumber: i + 1,
        rightLineNumber: null
      });
    }
  } else if (m > 0 && n > 0) {
    if (m * n <= MAX_LCS_CELLS) {
      const middleOps = computeLcsOps(
        leftLines,
        rightLines,
        normLeft,
        normRight,
        midLeftStart,
        midLeftEnd,
        midRightStart,
        midRightEnd
      );
      ops.push(...middleOps);
    } else {
      const fallbackOps = computeGreedyAnchorOps(
        leftLines,
        rightLines,
        normLeft,
        normRight,
        midLeftStart,
        midLeftEnd,
        midRightStart,
        midRightEnd
      );
      ops.push(...fallbackOps);
    }
  }

  // Push common suffix
  for (let k = 0; k < suffixLen; k++) {
    const li = leftLines.length - suffixLen + k;
    const ri = rightLines.length - suffixLen + k;
    ops.push({
      type: 'unchanged',
      line: rightLines[ri],
      leftLine: leftLines[li],
      rightLine: rightLines[ri],
      leftLineNumber: li + 1,
      rightLineNumber: ri + 1
    });
  }

  let added = 0;
  let removed = 0;
  let unchanged = 0;
  for (const op of ops) {
    if (op.type === 'added') added++;
    else if (op.type === 'removed') removed++;
    else unchanged++;
  }

  const sideBySide = buildSideBySideRows(ops);

  return {
    ops,
    sideBySide,
    stats: {
      added,
      removed,
      unchanged,
      totalLeft: leftLines.length,
      totalRight: rightLines.length,
      identical: added === 0 && removed === 0
    }
  };
}

function computeLcsOps(leftLines, rightLines, normLeft, normRight, lStart, lEnd, rStart, rEnd) {
  const m = lEnd - lStart;
  const n = rEnd - rStart;
  const cols = n + 1;
  const dp = new Int32Array((m + 1) * cols);

  // Suffix LCS DP table so forward reconstruction is deterministic
  for (let i = m - 1; i >= 0; i--) {
    const rowOffset = i * cols;
    const nextRowOffset = (i + 1) * cols;
    const nl = normLeft[lStart + i];
    for (let j = n - 1; j >= 0; j--) {
      if (nl === normRight[rStart + j]) {
        dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
      } else {
        const down = dp[nextRowOffset + j];
        const right = dp[rowOffset + j + 1];
        dp[rowOffset + j] = down >= right ? down : right;
      }
    }
  }

  const out = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (normLeft[lStart + i] === normRight[rStart + j]) {
      out.push({
        type: 'unchanged',
        line: rightLines[rStart + j],
        leftLine: leftLines[lStart + i],
        rightLine: rightLines[rStart + j],
        leftLineNumber: lStart + i + 1,
        rightLineNumber: rStart + j + 1
      });
      i++;
      j++;
    } else if (dp[(i + 1) * cols + j] >= dp[i * cols + j + 1]) {
      out.push({
        type: 'removed',
        line: leftLines[lStart + i],
        leftLineNumber: lStart + i + 1,
        rightLineNumber: null
      });
      i++;
    } else {
      out.push({
        type: 'added',
        line: rightLines[rStart + j],
        leftLineNumber: null,
        rightLineNumber: rStart + j + 1
      });
      j++;
    }
  }

  while (i < m) {
    out.push({
      type: 'removed',
      line: leftLines[lStart + i],
      leftLineNumber: lStart + i + 1,
      rightLineNumber: null
    });
    i++;
  }

  while (j < n) {
    out.push({
      type: 'added',
      line: rightLines[rStart + j],
      leftLineNumber: null,
      rightLineNumber: rStart + j + 1
    });
    j++;
  }

  return out;
}

function computeGreedyAnchorOps(leftLines, rightLines, normLeft, normRight, lStart, lEnd, rStart, rEnd) {
  const rightIndex = new Map();
  for (let j = rStart; j < rEnd; j++) {
    const key = normRight[j];
    if (!rightIndex.has(key)) rightIndex.set(key, []);
    rightIndex.get(key).push(j);
  }

  const out = [];
  let i = lStart;
  let j = rStart;

  while (i < lEnd && j < rEnd) {
    if (normLeft[i] === normRight[j]) {
      out.push({
        type: 'unchanged',
        line: rightLines[j],
        leftLine: leftLines[i],
        rightLine: rightLines[j],
        leftLineNumber: i + 1,
        rightLineNumber: j + 1
      });
      i++;
      j++;
      continue;
    }

    const positions = rightIndex.get(normLeft[i]);
    const nextMatch = positions ? positions.find((pos) => pos >= j && pos - j <= 32) : undefined;
    if (nextMatch !== undefined) {
      while (j < nextMatch) {
        out.push({
          type: 'added',
          line: rightLines[j],
          leftLineNumber: null,
          rightLineNumber: j + 1
        });
        j++;
      }
    } else {
      out.push({
        type: 'removed',
        line: leftLines[i],
        leftLineNumber: i + 1,
        rightLineNumber: null
      });
      i++;
    }
  }

  while (i < lEnd) {
    out.push({
      type: 'removed',
      line: leftLines[i],
      leftLineNumber: i + 1,
      rightLineNumber: null
    });
    i++;
  }

  while (j < rEnd) {
    out.push({
      type: 'added',
      line: rightLines[j],
      leftLineNumber: null,
      rightLineNumber: j + 1
    });
    j++;
  }

  return out;
}

/**
 * Pair adjacent removed and added blocks into aligned side-by-side rows.
 */
export function buildSideBySideRows(ops) {
  const rows = [];
  let i = 0;

  while (i < ops.length) {
    const op = ops[i];
    if (op.type === 'unchanged') {
      rows.push({
        left: { lineNumber: op.leftLineNumber, text: op.leftLine ?? op.line, type: 'unchanged' },
        right: { lineNumber: op.rightLineNumber, text: op.rightLine ?? op.line, type: 'unchanged' }
      });
      i++;
      continue;
    }

    const removedBatch = [];
    const addedBatch = [];
    while (i < ops.length && ops[i].type !== 'unchanged') {
      if (ops[i].type === 'removed') removedBatch.push(ops[i]);
      else addedBatch.push(ops[i]);
      i++;
    }

    const count = Math.max(removedBatch.length, addedBatch.length);
    for (let k = 0; k < count; k++) {
      const rem = removedBatch[k];
      const add = addedBatch[k];
      rows.push({
        left: rem ? { lineNumber: rem.leftLineNumber, text: rem.line, type: 'removed' } : null,
        right: add ? { lineNumber: add.rightLineNumber, text: add.line, type: 'added' } : null
      });
    }
  }

  return rows;
}

/**
 * Format a diffLines() result as a standard GNU unified diff string.
 */
export function formatUnifiedDiff(
  diffResult,
  { leftLabel = 'a/original.txt', rightLabel = 'b/modified.txt', contextLines = 3 } = {}
) {
  const { ops, stats } = diffResult;
  if (!ops || stats.identical) {
    return '';
  }

  const ctx = Math.max(0, Number.isFinite(Number(contextLines)) ? Number(contextLines) : 3);
  const changedIndices = [];
  for (let idx = 0; idx < ops.length; idx++) {
    if (ops[idx].type !== 'unchanged') {
      changedIndices.push(idx);
    }
  }

  // Merge overlapping hunk ranges
  const ranges = [];
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - ctx);
    const end = Math.min(ops.length - 1, idx + ctx);
    if (ranges.length > 0 && start <= ranges[ranges.length - 1].end + 1) {
      ranges[ranges.length - 1].end = Math.max(ranges[ranges.length - 1].end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  const lines = [`--- ${leftLabel}`, `+++ ${rightLabel}`];

  for (const range of ranges) {
    const slice = ops.slice(range.start, range.end + 1);

    let leftCount = 0;
    let rightCount = 0;
    let firstLeft = null;
    let firstRight = null;

    for (const op of slice) {
      if (op.type !== 'added') {
        leftCount++;
        if (firstLeft === null) firstLeft = op.leftLineNumber;
      }
      if (op.type !== 'removed') {
        rightCount++;
        if (firstRight === null) firstRight = op.rightLineNumber;
      }
    }

    // If a hunk has 0 lines on one side, anchor line number to previous line on that side (or 0)
    if (firstLeft === null) {
      let prevLeft = 0;
      for (let k = range.start - 1; k >= 0; k--) {
        if (ops[k].leftLineNumber !== null) {
          prevLeft = ops[k].leftLineNumber;
          break;
        }
      }
      firstLeft = prevLeft;
    }
    if (firstRight === null) {
      let prevRight = 0;
      for (let k = range.start - 1; k >= 0; k--) {
        if (ops[k].rightLineNumber !== null) {
          prevRight = ops[k].rightLineNumber;
          break;
        }
      }
      firstRight = prevRight;
    }

    lines.push(`@@ -${firstLeft},${leftCount} +${firstRight},${rightCount} @@`);

    for (const op of slice) {
      if (op.type === 'added') {
        lines.push(`+${op.line}`);
      } else if (op.type === 'removed') {
        lines.push(`-${op.line}`);
      } else {
        lines.push(` ${op.line}`);
      }
    }
  }

  return lines.join('\n');
}
