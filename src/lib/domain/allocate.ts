/**
 * Split an integer total into integer parts proportional to `weights`, using
 * the largest-remainder method. The parts always sum exactly to `total`.
 * Ties on the remainder are broken by the lower index, so results are stable.
 */
export function allocate(total: number, weights: number[]): number[] {
  if (!Number.isInteger(total) || total < 0) {
    throw new Error(`allocate: total must be a non-negative integer, got ${total}`);
  }
  if (weights.some((w) => !Number.isInteger(w) || w < 0)) {
    throw new Error("allocate: weights must be non-negative integers");
  }
  const sumW = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0) return [];
  if (sumW === 0) return weights.map(() => 0);

  // Exact integer arithmetic with BigInt to avoid float drift.
  const T = BigInt(total);
  const S = BigInt(sumW);
  const parts = weights.map((w) => (T * BigInt(w)) / S);
  const rems = weights.map((w, i) => ({ i, r: (T * BigInt(w)) % S }));

  let assigned = parts.reduce((a, b) => a + b, 0n);
  rems.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1));
  let k = 0;
  while (assigned < T) {
    parts[rems[k].i] += 1n;
    assigned += 1n;
    k++;
  }
  return parts.map(Number);
}
