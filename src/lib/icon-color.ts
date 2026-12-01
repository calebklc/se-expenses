/** Deterministic vivid tone per seed (category id/name) — makes category icons colorful. */
const TONES = [
  "oklch(0.646 0.222 41.116)", // red
  "oklch(0.715 0.172 70.08)", // amber
  "oklch(0.627 0.194 149.214)", // green
  "oklch(0.6 0.118 184.704)", // teal
  "oklch(0.588 0.158 247.85)", // blue
  "oklch(0.556 0.24 302.321)", // purple
  "oklch(0.67 0.182 293.5)", // violet
  "oklch(0.577 0.245 27.325)", // orange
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
