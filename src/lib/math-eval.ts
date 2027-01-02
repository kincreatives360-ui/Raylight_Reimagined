/**
 * Rounds a number to 2 decimal places while normalizing `-0` to `0`.
 */
export function round2(v: number): number {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? 0 : r;
}

/**
 * Safe recursive-descent math evaluator for Raylight scrubbable NumberFields.
 * Supports:
 * - Basic arithmetic: +, -, *, /, parentheses
 * - Relative prefix: "+10" -> current + 10, "*2" -> current * 2, "/2" -> current / 2
 * - Percentage: "50%" -> current * 0.5
 * Zero eval() / Function() usage.
 */
export function evaluateMathExpression(rawInput: string, currentValue: number): number | null {
  const trimmed = rawInput.trim().replace(/,/g, '');
  if (!trimmed) return null;

  // Standalone percentage relative to current value (e.g. "50%")
  const pctMatch = trimmed.match(/^([+-]?\d*\.?\d+)%$/);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    return Number.isFinite(pct) ? (currentValue * pct) / 100 : null;
  }

  // Relative prefix (+10, *2, /4) — note "-10" is treated as literal negative -10
  let expr = trimmed;
  if (/^[+*/]/.test(expr)) {
    expr = `${currentValue}${expr}`;
  }

  const tokens = tokenize(expr);
  if (!tokens) return null;

  let pos = 0;

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < tokens!.length && (tokens![pos] === '+' || tokens![pos] === '-')) {
      const op = tokens![pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < tokens!.length && (tokens![pos] === '*' || tokens![pos] === '/')) {
      const op = tokens![pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/' && right === 0) return null;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number | null {
    if (pos >= tokens!.length) return null;
    const tok = tokens![pos];
    if (tok === '+') {
      pos++;
      return parseFactor();
    }
    if (tok === '-') {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }
    if (tok === '(') {
      pos++;
      const val = parseExpression();
      if (val === null || tokens![pos] !== ')') return null;
      pos++;
      return val;
    }
    const num = Number(tok);
    if (!Number.isFinite(num)) return null;
    pos++;
    return num;
  }

  const result = parseExpression();
  if (result === null || pos !== tokens.length || !Number.isFinite(result)) return null;
  return result;
}

function tokenize(expr: string): string[] | null {
  const tokens: string[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if ('+-*/()'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        if (expr[i] === '.') dotCount++;
        if (dotCount > 1) return null;
        numStr += expr[i++];
      }
      tokens.push(numStr);
      continue;
    }
    return null;
  }
  return tokens;
}
