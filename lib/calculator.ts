// Safe Rupiah arithmetic expression evaluator & split-bill helpers.
// Zero React Native or Firebase imports.

import { formatLiveRupiahInput } from './uxHelpers.ts';

const MAX_RESULT = 9_007_199_254_740_991;

type Token = { kind: 'num'; value: number } | { kind: 'op'; op: '+' | '-' | '*' | '/' };

/**
 * Parses a Rupiah token like `"25.000"`, `"15000"`, or `"12,5"` into a finite number.
 * Indonesian thousand dots (`25.000`) are stripped cleanly before numeric parsing.
 */
function parseNumericToken(raw: string): number | null {
  if (!raw) return null;
  // Strip Indonesian thousand separators when all dot-groups after the first have 3 digits,
  // or strip dots when multiple dots exist; allow single decimal comma/dot otherwise.
  let normalized = raw.replace(/\s+/g, '');
  if (/^\d{1,3}(\.\d{3})+$/.test(normalized)) {
    normalized = normalized.replace(/\./g, '');
  } else {
    normalized = normalized.replace(/\./g, '').replace(',', '.');
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function tokenize(raw: string): Token[] | null {
  const cleaned = raw
    .trim()
    .replace(/[×xX]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/[−–—]/g, '-');
  if (!cleaned) return null;

  const tokens: Token[] = [];
  let i = 0;

  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      // Disallow leading binary operators (except leading unary + handled below) or consecutive operators.
      if (tokens.length === 0 || tokens[tokens.length - 1].kind === 'op') return null;
      tokens.push({ kind: 'op', op: ch });
      i += 1;
      continue;
    }
    if (/[0-9.,]/.test(ch)) {
      let j = i;
      while (j < cleaned.length && /[0-9.,]/.test(cleaned[j])) j += 1;
      const num = parseNumericToken(cleaned.slice(i, j));
      if (num === null) return null;
      tokens.push({ kind: 'num', value: num });
      i = j;
      continue;
    }
    return null;
  }

  if (tokens.length === 0 || tokens[tokens.length - 1].kind === 'op') return null;
  return tokens;
}

/**
 * Safely evaluates a simple arithmetic expression (`+`, `-`, `*`, `/`, `×`, `÷`)
 * with Indonesian Rupiah grouping (`"25.000 + 15.000"`, `"150.000 ÷ 3"`).
 * Returns a positive whole Rupiah integer, or `null` if invalid, non-positive, or division by zero.
 */
export function evaluateAmountExpression(raw: string): number | null {
  const tokens = tokenize(raw);
  if (!tokens) return null;

  // Pass 1: * and /
  const reduced: Token[] = [];
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];
    if (tok.kind === 'op' && (tok.op === '*' || tok.op === '/')) {
      const prev = reduced.pop();
      const next = tokens[i + 1];
      if (!prev || prev.kind !== 'num' || !next || next.kind !== 'num') return null;
      if (tok.op === '/' && next.value === 0) return null;
      const val = tok.op === '*' ? prev.value * next.value : prev.value / next.value;
      if (!Number.isFinite(val)) return null;
      reduced.push({ kind: 'num', value: val });
      i += 2;
      continue;
    }
    reduced.push(tok);
    i += 1;
  }

  // Pass 2: + and -
  const first = reduced[0];
  if (!first || first.kind !== 'num') return null;
  let total = first.value;
  for (let k = 1; k < reduced.length; k += 2) {
    const opTok = reduced[k];
    const numTok = reduced[k + 1];
    if (!opTok || opTok.kind !== 'op' || !numTok || numTok.kind !== 'num') return null;
    total = opTok.op === '+' ? total + numTok.value : total - numTok.value;
  }

  const rounded = Math.round(total);
  if (!Number.isSafeInteger(rounded) || rounded <= 0 || rounded > MAX_RESULT) return null;
  return rounded;
}

/** Formats an evaluated expression or splits the current amount equally by `divisor` (e.g., split bill ÷2, ÷3). */
export function splitAmount(raw: string, divisor: number): string {
  if (!Number.isFinite(divisor) || divisor < 2) return raw;
  const base = evaluateAmountExpression(raw);
  if (base === null) return '';
  const perPerson = Math.round(base / divisor);
  if (perPerson <= 0) return '';
  return formatLiveRupiahInput(String(perPerson));
}
