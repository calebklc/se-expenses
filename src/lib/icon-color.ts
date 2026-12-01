/** Deterministic vivid tone per seed (category id/name) — makes category icons colorful. */
const TONES = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-2)",
];

export function iconTone(seed: string | null | undefined): string {
  if (!seed) return TONES[0]!;
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return TONES[(h >>> 0) % TONES.length]!;
}
