/** Rates per hour; mean wait returned in minutes. Stable Erlang-B recurrence -> C. */
export function erlangC(lambda, mu, taps) {
  if (!(lambda >= 0) || !(mu > 0) || !Number.isInteger(taps) || taps < 1) throw new RangeError('Invalid queue inputs');
  const utilisation = lambda / (taps * mu);
  if (utilisation >= 1) return { utilisation, probabilityWait: 1, waitMinutes: Infinity, unstable: true };
  const a = lambda / mu;
  let b = 1;
  for (let k = 1; k <= taps; k++) b = a * b / (k + a * b);
  const probabilityWait = b / (1 - utilisation + utilisation * b);
  return { utilisation, probabilityWait, waitMinutes: probabilityWait / (taps * mu - lambda) * 60, unstable: false };
}

export function minimumTaps(lambda, mu, targetMinutes) {
  if (!(targetMinutes > 0)) throw new RangeError('Wait target must be positive');
  // Start at the first stable c; monotone Wq allows an exponential bracket + binary search.
  let lo = Math.max(1, Math.floor(lambda / mu) + 1), hi = lo;
  while (erlangC(lambda, mu, hi).waitMinutes > targetMinutes) hi *= 2;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (erlangC(lambda, mu, mid).waitMinutes <= targetMinutes) hi = mid;
    else lo = mid + 1;
  }
  return lo;
}
