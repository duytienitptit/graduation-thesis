export const DEPOSIT_PERCENT = 30;

/** VND has no fractional unit. Round the 30% deposit up to the next whole dong. */
export function depositBreakdown(total: number) {
  if (!Number.isSafeInteger(total) || total <= 0) throw new RangeError('Invalid VND total');
  const deposit = Number((BigInt(total) * BigInt(DEPOSIT_PERCENT) + 99n) / 100n);
  return { total, percent: DEPOSIT_PERCENT, deposit, remaining: total - deposit };
}
