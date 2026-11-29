import { CellNumberFormat, SpreadsheetCell } from '../types/editor';

export function colIndexToLetter(colIdx: number): string {
  let result = '';
  let n = colIdx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

export function letterToColIndex(letters: string): number {
  let col = 0;
  const upper = letters.toUpperCase();
  for (let i = 0; i < upper.length; i++) {
    col = col * 26 + (upper.charCodeAt(i) - 64);
  }
  return col - 1;
}

export function parseCellCoord(coord: string): { row: number; col: number } | null {
  const m = coord.trim().toUpperCase().match(/^\$?([A-Z]+)\$?(\d+)$/);
  if (!m) return null;
  return {
    col: letterToColIndex(m[1]),
    row: parseInt(m[2], 10) - 1,
  };
}

export function makeCellKey(row: number, col: number): string {
  return `${colIndexToLetter(col)}${row + 1}`;
}

function expandRangeKeys(startCoord: string, endCoord: string): string[] {
  const start = parseCellCoord(startCoord);
  const end = parseCellCoord(endCoord);
  if (!start || !end) return [];
  const rMin = Math.min(start.row, end.row);
  const rMax = Math.max(start.row, end.row);
  const cMin = Math.min(start.col, end.col);
  const cMax = Math.max(start.col, end.col);

  const keys: string[] = [];
  for (let r = rMin; r <= rMax; r++) {
    for (let c = cMin; c <= cMax; c++) {
      keys.push(makeCellKey(r, c));
    }
  }
  return keys;
}

function splitTopLevelArgs(argStr: string): string[] {
  const args: string[] = [];
  let current = '';
  let depth = 0;
  let inQuotes = false;

  for (let i = 0; i < argStr.length; i++) {
    const ch = argStr[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (!inQuotes && ch === '(') {
      depth++;
      current += ch;
    } else if (!inQuotes && ch === ')') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if (!inQuotes && ch === ',' && depth === 0) {
      args.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim() !== '') args.push(current.trim());
  return args;
}

export function evaluateCellValue(
  key: string,
  cells: Record<string, SpreadsheetCell>,
  visited = new Set<string>()
): string | number {
  const upperKey = key.toUpperCase();
  if (visited.has(upperKey)) return '#REF!';
  const cell = cells[upperKey];
  if (!cell || cell.raw === '') return '';
  const raw = cell.raw.trim();

  if (!raw.startsWith('=')) {
    const num = Number(raw);
    return raw !== '' && !Number.isNaN(num) && /^-?\d+(\.\d+)?$/.test(raw) ? num : raw;
  }

  const nextVisited = new Set(visited);
  nextVisited.add(upperKey);
  return evaluateExpression(raw.slice(1).trim(), cells, nextVisited);
}

function toNumericList(
  args: string[],
  cells: Record<string, SpreadsheetCell>,
  visited: Set<string>
): number[] {
  const nums: number[] = [];
  for (const arg of args) {
    const rangeMatch = arg.match(/^\$?([A-Z]+\$?\d+):\$?([A-Z]+\$?\d+)$/i);
    if (rangeMatch) {
      const keys = expandRangeKeys(rangeMatch[1], rangeMatch[2]);
      for (const k of keys) {
        const val = evaluateCellValue(k, cells, visited);
        if (typeof val === 'number' && !Number.isNaN(val)) nums.push(val);
      }
    } else {
      const val = evaluateExpression(arg, cells, visited);
      if (typeof val === 'number' && !Number.isNaN(val)) nums.push(val);
      else if (typeof val === 'string' && val !== '' && !Number.isNaN(Number(val))) {
        nums.push(Number(val));
      }
    }
  }
  return nums;
}

function toAnyList(
  args: string[],
  cells: Record<string, SpreadsheetCell>,
  visited: Set<string>
): Array<string | number> {
  const items: Array<string | number> = [];
  for (const arg of args) {
    const rangeMatch = arg.match(/^\$?([A-Z]+\$?\d+):\$?([A-Z]+\$?\d+)$/i);
    if (rangeMatch) {
      const keys = expandRangeKeys(rangeMatch[1], rangeMatch[2]);
      for (const k of keys) {
        items.push(evaluateCellValue(k, cells, visited));
      }
    } else {
      items.push(evaluateExpression(arg, cells, visited));
    }
  }
  return items;
}

function evaluateCondition(
  condExpr: string,
  cells: Record<string, SpreadsheetCell>,
  visited: Set<string>
): boolean {
  const ops = ['>=', '<=', '<>', '!=', '=', '>', '<'] as const;
  for (const op of ops) {
    // Find op outside quotes and parens
    let depth = 0;
    let inQuotes = false;
    for (let i = 0; i <= condExpr.length - op.length; i++) {
      const ch = condExpr[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === '(') depth++;
      else if (!inQuotes && ch === ')') depth--;
      else if (!inQuotes && depth === 0 && condExpr.slice(i, i + op.length) === op) {
        const left = evaluateExpression(condExpr.slice(0, i).trim(), cells, visited);
        const right = evaluateExpression(condExpr.slice(i + op.length).trim(), cells, visited);
        const lNum = Number(left);
        const rNum = Number(right);
        const bothNum =
          left !== '' && right !== '' && !Number.isNaN(lNum) && !Number.isNaN(rNum);
        switch (op) {
          case '>=':
            return bothNum ? lNum >= rNum : String(left) >= String(right);
          case '<=':
            return bothNum ? lNum <= rNum : String(left) <= String(right);
          case '<>':
          case '!=':
            return bothNum ? lNum !== rNum : String(left) !== String(right);
          case '=':
            return bothNum ? lNum === rNum : String(left) === String(right);
          case '>':
            return bothNum ? lNum > rNum : String(left) > String(right);
          case '<':
            return bothNum ? lNum < rNum : String(left) < String(right);
        }
      }
    }
  }
  const val = evaluateExpression(condExpr, cells, visited);
  return Boolean(val && val !== 'FALSE' && val !== '0');
}

function evaluateExpression(
  expr: string,
  cells: Record<string, SpreadsheetCell>,
  visited: Set<string>
): string | number {
  const trimmed = expr.trim();
  if (!trimmed) return '';

  // Quoted string literal
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    // Check it's a single literal without operators outside
    let closedEarly = false;
    for (let i = 1; i < trimmed.length - 1; i++) {
      if (trimmed[i] === '"') {
        closedEarly = true;
        break;
      }
    }
    if (!closedEarly) return trimmed.slice(1, -1);
  }

  // Replace function calls iteratively from innermost/top-level
  const fnMatch = trimmed.match(/^([A-Z]+)\((.*)\)$/i);
  if (fnMatch) {
    // Ensure outer parens match each other
    let depth = 0;
    let inQuotes = false;
    let matchesWhole = true;
    const startParen = trimmed.indexOf('(');
    for (let i = startParen; i < trimmed.length - 1; i++) {
      const ch = trimmed[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (!inQuotes && ch === '(') depth++;
      else if (!inQuotes && ch === ')') {
        depth--;
        if (depth === 0) {
          matchesWhole = false;
          break;
        }
      }
    }

    if (matchesWhole) {
      const fnName = fnMatch[1].toUpperCase();
      const args = splitTopLevelArgs(fnMatch[2]);

      switch (fnName) {
        case 'SUM': {
          const nums = toNumericList(args, cells, visited);
          return nums.reduce((a, b) => a + b, 0);
        }
        case 'AVERAGE':
        case 'AVG': {
          const nums = toNumericList(args, cells, visited);
          return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
        }
        case 'MIN': {
          const nums = toNumericList(args, cells, visited);
          return nums.length ? Math.min(...nums) : 0;
        }
        case 'MAX': {
          const nums = toNumericList(args, cells, visited);
          return nums.length ? Math.max(...nums) : 0;
        }
        case 'COUNT': {
          return toNumericList(args, cells, visited).length;
        }
        case 'COUNTA': {
          return toAnyList(args, cells, visited).filter((v) => v !== '').length;
        }
        case 'MEDIAN': {
          const nums = toNumericList(args, cells, visited).sort((a, b) => a - b);
          if (!nums.length) return 0;
          const mid = Math.floor(nums.length / 2);
          return nums.length % 2 === 0 ? (nums[mid - 1] + nums[mid]) / 2 : nums[mid];
        }
        case 'ROUND': {
          const val = Number(evaluateExpression(args[0] || '0', cells, visited));
          const digits = Number(evaluateExpression(args[1] || '0', cells, visited));
          const factor = Math.pow(10, digits);
          return Math.round(val * factor) / factor;
        }
        case 'ABS': {
          return Math.abs(Number(evaluateExpression(args[0] || '0', cells, visited)));
        }
        case 'SQRT': {
          return Math.sqrt(Math.max(0, Number(evaluateExpression(args[0] || '0', cells, visited))));
        }
        case 'POWER': {
          const base = Number(evaluateExpression(args[0] || '0', cells, visited));
          const exp = Number(evaluateExpression(args[1] || '1', cells, visited));
          return Math.pow(base, exp);
        }
        case 'IF': {
          const cond = evaluateCondition(args[0] || '', cells, visited);
          return evaluateExpression(cond ? args[1] || '""' : args[2] || '""', cells, visited);
        }
        case 'AND': {
          return args.every((a) => evaluateCondition(a, cells, visited)) ? 'TRUE' : 'FALSE';
        }
        case 'OR': {
          return args.some((a) => evaluateCondition(a, cells, visited)) ? 'TRUE' : 'FALSE';
        }
        case 'CONCAT': {
          return toAnyList(args, cells, visited).map((v) => String(v)).join('');
        }
        case 'LEN': {
          return String(evaluateExpression(args[0] || '""', cells, visited)).length;
        }
        case 'UPPER': {
          return String(evaluateExpression(args[0] || '""', cells, visited)).toUpperCase();
        }
        case 'LOWER': {
          return String(evaluateExpression(args[0] || '""', cells, visited)).toLowerCase();
        }
        case 'TRIM': {
          return String(evaluateExpression(args[0] || '""', cells, visited)).trim();
        }
      }
    }
  }

  // Single cell reference
  const singleRef = parseCellCoord(trimmed);
  if (singleRef) {
    const val = evaluateCellValue(makeCellKey(singleRef.row, singleRef.col), cells, visited);
    return val === '' ? 0 : val;
  }

  // Resolve embedded function calls and cell references for arithmetic expressions
  try {
    let resolved = trimmed;

    // Replace nested function calls first (up to 6 passes)
    for (let pass = 0; pass < 6; pass++) {
      let replaced = false;
      resolved = resolved.replace(
        /\b([A-Z]+)\(([^()]*)\)/gi,
        (_match, fn: string, inner: string) => {
          replaced = true;
          const val = evaluateExpression(`${fn}(${inner})`, cells, visited);
          return typeof val === 'string' ? JSON.stringify(val) : String(val);
        }
      );
      if (!replaced) break;
    }

    // Replace cell references outside quotes
    resolved = resolved.replace(/"[^"]*"|\$?([A-Z]+)\$?(\d+)/gi, (full, col, row) => {
      if (full.startsWith('"')) return full;
      const key = `${col.toUpperCase()}${row}`;
      const val = evaluateCellValue(key, cells, visited);
      if (val === '') return '0';
      return typeof val === 'string' ? JSON.stringify(val) : String(val);
    });

    // Safe arithmetic evaluation (only allow numbers, strings, math ops, parens, spaces)
    const strippedQuotes = resolved.replace(/"[^"]*"/g, '');
    if (!/^[\d+\-*/^().\s,<>!=]+$/.test(strippedQuotes)) {
      return '#ERR!';
    }
    const jsExpr = resolved.replace(/\^/g, '**');
    const fn = new Function(`"use strict"; return (${jsExpr});`);
    const out = fn();
    if (typeof out === 'number' && !Number.isFinite(out)) return '#DIV/0!';
    return out;
  } catch {
    return '#ERR!';
  }
}

export function formatCellDisplay(
  value: string | number,
  numberFormat?: CellNumberFormat
): string {
  if (value === '' || value === undefined || value === null) return '';
  if (typeof value === 'string') {
    if (value.startsWith('#')) return value;
    const maybeNum = Number(value);
    if (numberFormat && numberFormat !== 'general' && value.trim() !== '' && !Number.isNaN(maybeNum)) {
      value = maybeNum;
    } else {
      return value;
    }
  }

  const num = Number(value);
  if (Number.isNaN(num)) return String(value);

  switch (numberFormat) {
    case 'currency-twd':
      return `NT$ ${Math.round(num).toLocaleString('zh-TW')}`;
    case 'currency-usd':
      return `$${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    case 'percent':
      return `${(num * 100).toFixed(1)}%`;
    case 'number':
      return num.toLocaleString('zh-TW');
    case 'decimal2':
      return num.toLocaleString('zh-TW', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    case 'general':
    default:
      return Number.isInteger(num)
        ? String(num)
        : Number(num.toFixed(4)).toString();
  }
}
