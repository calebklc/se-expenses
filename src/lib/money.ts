/**
 * Convert `amount` from `from` to `to` using USD-pivot rates (units of currency per 1 USD).
 * `override` (an already-converted primary-currency amount) wins when present. Missing
 * rates fall back to 1 — the UI is expected to flag that case.
 */
export function convertAmount(
  amount: number,
  from: string,
  to: string,
  rates: Record<string, number>,
  override?: number | null,
): number {
  if (override != null) return override;
  return (amount * (rates[to] ?? 1)) / (rates[from] ?? 1);
}

export function formatMoney(amount: number, currency: string): string {
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
