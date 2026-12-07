/** VND has no fractional unit. Round the 30% deposit up to the next whole dong. */
export function depositBreakdown(total: number) {
  if (!Number.isSafeInteger(total) || total <= 0) throw new RangeError('Invalid VND total');
  const deposit = Number((BigInt(total) * 3n + 9n) / 10n);
  return { total, percent: 30 as const, deposit, remaining: total - deposit };
}
