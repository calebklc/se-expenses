/**
 * Weighted shares of `total` (raw floats; round only at display).
 * Weights are normalized, so [1,1,1] and [50,30,20] both partition `total` exactly.
 */
export function splitShares(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (weights.length === 0 || sum === 0) return weights.map(() => 0);
  return weights.map((w) => (total * w) / sum);
}
