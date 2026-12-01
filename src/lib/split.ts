/**
 * Weighted shares of `total` (raw floats; round only at display).
 * Weights are normalized, so [1,1,1] and [50,30,20] both partition `total` exactly.
 */
export function splitShares(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || sum === 0) return weights.map(() => 0);
  return weights.map((w) => (total * w) / sum);
}

/** Rescale positive values so they sum to exactly 100 (percent view of legacy weights). */
export function normalizeToHundred(values: number[]): number[] {
  const sum = values.reduce((a, b) => a + b, 0);
  if (values.length === 0 || sum <= 0) return values;
  return values.map((v) => (v * 100) / sum);
}

/** Equal 100/n percentage for each of n slots (n>0). */
export function evenPercents(n: number): number[] {
  if (n <= 0) return [];
  return Array.from({ length: n }, () => 100 / n);
}
