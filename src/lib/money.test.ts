import { describe, expect, it } from "vitest";
import { convertAmount, formatMoney } from "./money";

describe("convertAmount", () => {
  const rates = { USD: 1, HKD: 7.8, EUR: 0.92 };

  it("converts via the USD pivot", () => {
    expect(convertAmount(8, "USD", "HKD", rates)).toBeCloseTo(62.4, 10);
  });

  it("converts between two non-USD currencies", () => {
    expect(convertAmount(100, "EUR", "HKD", rates)).toBeCloseTo((100 * 7.8) / 0.92, 10);
  });

  it("lets a pinned override win", () => {
    expect(convertAmount(8, "USD", "HKD", rates, 58)).toBe(58);
  });

  it("falls back to rate 1 for unknown currencies", () => {
    expect(convertAmount(30, "XYZ", "USD", rates)).toBeCloseTo(30, 10);
  });
});

describe("formatMoney", () => {
  it("formats with the currency symbol and 2 decimals", () => {
    const s = formatMoney(1234.5, "EUR");
    expect(s).toContain("1,234.50");
  });
});
