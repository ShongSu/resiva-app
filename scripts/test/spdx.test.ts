import { describe, expect, it } from 'vitest';
import { evaluateLicense } from '../lib/spdx.mjs';

describe('evaluateLicense', () => {
  it('passes a single allowed license', () => {
    expect(evaluateLicense('MIT')).toEqual({ ok: true });
    expect(evaluateLicense('Apache-2.0')).toEqual({ ok: true });
  });

  it('fails a single license outside the allow list', () => {
    expect(evaluateLicense('GPL-3.0-only')).toEqual({ ok: false, reason: 'not in the allow list' });
  });

  it('passes OR when one branch is allowed', () => {
    expect(evaluateLicense('MIT OR CC0-1.0')).toEqual({ ok: true });
    expect(evaluateLicense('GPL-3.0-only OR MIT')).toEqual({ ok: true });
  });

  it('fails AND when one branch is not allowed', () => {
    expect(evaluateLicense('MIT AND CC-BY-4.0').ok).toBe(false);
    expect(evaluateLicense('MIT AND ISC')).toEqual({ ok: true });
  });

  it('gives AND higher precedence than OR', () => {
    // GPL OR (MIT AND ISC) 通过；(GPL OR MIT) AND CC 不通过。
    expect(evaluateLicense('GPL-3.0-only OR MIT AND ISC').ok).toBe(true);
    expect(evaluateLicense('GPL-3.0-only OR MIT AND CC-BY-4.0').ok).toBe(false);
  });

  it('honours parentheses', () => {
    expect(evaluateLicense('(MIT OR CC0-1.0) AND ISC').ok).toBe(true);
    expect(evaluateLicense('(GPL-3.0-only OR CC0-1.0) AND ISC').ok).toBe(false);
  });

  it('judges X WITH exception by X', () => {
    expect(evaluateLicense('Apache-2.0 WITH LLVM-exception').ok).toBe(true);
    expect(evaluateLicense('GPL-2.0-only WITH Classpath-exception-2.0').ok).toBe(false);
  });

  it('fails a missing or non-string field', () => {
    expect(evaluateLicense(undefined)).toEqual({ ok: false, reason: 'license field is missing' });
    expect(evaluateLicense('')).toEqual({ ok: false, reason: 'license field is missing' });
    expect(evaluateLicense({ type: 'MIT' })).toEqual({
      ok: false,
      reason: 'license field is not a string',
    });
  });

  it('fails UNLICENSED and SEE LICENSE IN', () => {
    expect(evaluateLicense('UNLICENSED')).toEqual({ ok: false, reason: 'UNLICENSED' });
    const result = evaluateLicense('SEE LICENSE IN LICENSE');
    expect(result.ok).toBe(false);
  });

  it('fails strings that cannot be parsed', () => {
    for (const text of ['MIT AND', '(MIT', 'MIT OR OR ISC', 'MIT WITH', ') MIT']) {
      const result = evaluateLicense(text);
      expect(result.ok, text).toBe(false);
      expect(result.ok === false && result.reason).toContain('cannot parse');
    }
  });
});
