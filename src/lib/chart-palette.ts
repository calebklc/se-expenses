/** Shared chart palette — references theme CSS vars so light/dark adapt automatically. */
export const PIE_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export function pieColor(i: number): string {
  return PIE_COLORS[i % PIE_COLORS.length]!;
}
