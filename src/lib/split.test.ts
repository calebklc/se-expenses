import { describe, expect, it } from "vitest";
import { splitShares } from "./split";

describe("splitShares", () => {
  it("splits equally for unit weights", () => {
    const shares = splitShares(30, [1, 1, 1]);
    expect(shares).toHaveLength(3);
    expect(shares.reduce((a, b) => a + b, 0)).toBeCloseTo(30, 10);
    expect(shares.every((s) => Math.abs(s - 10) < 1e-9)).toBe(true);
  });

  it("honors custom weights", () => {
    expect(splitShares(100, [50, 30, 20])).toEqual([50, 30, 20]);
  });

  it("normalizes weights", () => {
    const shares = splitShares(90, [3, 6]);
    expect(shares).toEqual([30, 60]);
  });

  it("returns an empty list for no weights", () => {
    expect(splitShares(30, [])).toEqual([]);
  });
});
