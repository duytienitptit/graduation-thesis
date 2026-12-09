import { describe, expect, it } from '@jest/globals';
import { depositBreakdown } from '@shirt-design/shared';

describe('30% deposit in whole VND', () => {
  it.each([
    [95000, 28500, 66500],
    [1805000, 541500, 1263500],
    [99999, 30000, 69999],
    [1, 1, 0],
  ])('splits %i VND', (total, deposit, remaining) => {
    expect(depositBreakdown(total)).toEqual({ total, percent: 30, deposit, remaining });
  });
  it.each([0, -1, 1.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'rejects invalid total %s',
    (total) => {
      expect(() => depositBreakdown(total)).toThrow(RangeError);
    },
  );
  it('calculates large safe integers without losing a dong', () => {
    const total = Number.MAX_SAFE_INTEGER;
    const result = depositBreakdown(total);
    expect(BigInt(result.deposit)).toBe((BigInt(total) * 3n + 9n) / 10n);
    expect(result.deposit + result.remaining).toBe(total);
  });
});
