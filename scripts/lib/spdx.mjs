/**
 * 许可证表达式判定（security-design 第 5 节；NFR2.24）。
 * 词法：标识符、AND、OR、WITH、括号；AND 优先于 OR；`X WITH 例外` 按 X 判定。
 */

/** 允许清单（SPDX 标识符）。 */
export const ALLOWED_LICENSES = Object.freeze([
  'MIT',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'Apache-2.0',
  '0BSD',
  'MPL-2.0',
]);

/**
 * @typedef {{ ok: true } | { ok: false, reason: string }} LicenseResult
 */

/** @param {string} text */
function tokenize(text) {
  return text.match(/\(|\)|[^\s()]+/g) ?? [];
}

/**
 * 递归下降解析并求值：返回是否通过；表达式不合法时抛错。
 * @param {string[]} tokens
 * @param {readonly string[]} allowList
 */
function evaluateTokens(tokens, allowList) {
  let position = 0;
  const peek = () => tokens[position];
  const isKeyword = (/** @type {string | undefined} */ token) =>
    token === 'AND' || token === 'OR' || token === 'WITH';

  /** @returns {boolean} */
  function parseOr() {
    let result = parseAnd();
    while (peek() === 'OR') {
      position += 1;
      const right = parseAnd();
      result = result || right;
    }
    return result;
  }

  /** @returns {boolean} */
  function parseAnd() {
    let result = parseTerm();
    while (peek() === 'AND') {
      position += 1;
      const right = parseTerm();
      result = result && right;
    }
    return result;
  }

  /** @returns {boolean} */
  function parseTerm() {
    const token = peek();
    if (token === undefined) throw new Error('unexpected end of expression');
    if (token === '(') {
      position += 1;
      const inner = parseOr();
      if (peek() !== ')') throw new Error('missing closing parenthesis');
      position += 1;
      return inner;
    }
    if (token === ')' || isKeyword(token)) throw new Error(`unexpected "${token}"`);
    position += 1;
    // 末尾的 "+" 表示"该版本或更高"，按基础标识符判定。
    const identifier = token.endsWith('+') ? token.slice(0, -1) : token;
    if (peek() === 'WITH') {
      position += 1;
      const exception = peek();
      if (exception === undefined || exception === '(' || exception === ')' || isKeyword(exception))
        throw new Error('missing license exception after WITH');
      position += 1;
    }
    return allowList.includes(identifier);
  }

  const result = parseOr();
  if (position < tokens.length) throw new Error(`unexpected "${tokens[position]}"`);
  return result;
}

/**
 * @param {unknown} expression
 * @param {readonly string[]} [allowList]
 * @returns {LicenseResult}
 */
export function evaluateLicense(expression, allowList = ALLOWED_LICENSES) {
  if (expression === undefined || expression === null || expression === '') {
    return { ok: false, reason: 'license field is missing' };
  }
  if (typeof expression !== 'string') {
    return { ok: false, reason: 'license field is not a string' };
  }
  const trimmed = expression.trim();
  if (trimmed === '') return { ok: false, reason: 'license field is missing' };
  if (trimmed === 'UNLICENSED') return { ok: false, reason: 'UNLICENSED' };
  if (trimmed.startsWith('SEE LICENSE IN')) {
    return { ok: false, reason: 'license is only given as a file reference' };
  }
  try {
    const passed = evaluateTokens(tokenize(trimmed), allowList);
    return passed ? { ok: true } : { ok: false, reason: 'not in the allow list' };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, reason: `cannot parse license expression (${message})` };
  }
}
