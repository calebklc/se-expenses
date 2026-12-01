import { describe, expect, it } from "vitest";
import { evenPercents, normalizeToHundred, splitShares } from "./split";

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

describe("normalizeToHundred/evenPercents", () => {
  it("rescales legacy weights to percentages", () => {
    expect(normalizeToHundred([1, 1, 1])).toEqual([100 / 3, 100 / 3, 100 / 3]);
    expect(normalizeToHundred([50, 30, 20])).toEqual([50, 30, 20]);
    expect(normalizeToHundred([2, 2])).toEqual([50, 50]);
  });

  it("leaves empty or zero-sum input alone", () => {
    expect(normalizeToHundred([])).toEqual([]);
    expect(normalizeToHundred([0, 0])).toEqual([0, 0]);
  });

  it("splits evenly", () => {
    expect(evenPercents(4)).toEqual([25, 25, 25, 25]);
    expect(evenPercents(0)).toEqual([]);
  });

  it("percent weights produce the same shares as raw weights", () => {
    expect(splitShares(30, [60, 40])).toEqual(splitShares(30, [6, 4]));
  });
});
