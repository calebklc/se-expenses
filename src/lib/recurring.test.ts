import { describe, expect, it } from "vitest";
import { advanceDate, dueOccurrences, forecast, missedOccurrences } from "./recurring";

describe("advanceDate", () => {
  it("steps days", () => {
    expect(advanceDate("2026-01-01", "daily", 3)).toBe("2026-01-04");
  });

  it("steps weeks", () => {
    expect(advanceDate("2026-01-01", "weekly", 2)).toBe("2026-01-15");
  });

  it("clamps month ends", () => {
    expect(advanceDate("2026-01-31", "monthly", 1)).toBe("2026-02-28");
    expect(advanceDate("2024-01-31", "monthly", 1)).toBe("2024-02-29");
    expect(advanceDate("2026-12-15", "monthly", 2)).toBe("2027-02-15");
  });

  it("clamps leap day in yearly steps", () => {
    expect(advanceDate("2024-02-29", "yearly", 1)).toBe("2025-02-28");
    expect(advanceDate("2024-02-29", "yearly", 4)).toBe("2028-02-29");
  });

  it("crosses year boundaries", () => {
    expect(advanceDate("2026-11-30", "monthly", 2)).toBe("2027-01-30");
  });

  it("supports negative steps (date-picker presets)", () => {
    expect(advanceDate("2026-01-15", "monthly", -1)).toBe("2025-12-15");
    expect(advanceDate("2026-03-31", "monthly", -1)).toBe("2026-02-28");
    expect(advanceDate("2026-01-01", "weekly", -1)).toBe("2025-12-25");
    expect(advanceDate("2026-01-01", "yearly", -1)).toBe("2025-01-01");
  });
});

describe("dueOccurrences", () => {
  it("collects all dates up to asOf and advances next", () => {
    const rule = {
      next_date: "2026-01-01",
      interval: "monthly",
      interval_count: 1,
      end_date: null,
    } as const;
    expect(dueOccurrences(rule, "2026-03-15")).toEqual({
      dates: ["2026-01-01", "2026-02-01", "2026-03-01"],
      next: "2026-04-01",
    });
  });

  it("respects end_date", () => {
    const rule = {
      next_date: "2026-01-01",
      interval: "monthly",
      interval_count: 1,
      end_date: "2026-02-15",
    } as const;
    expect(dueOccurrences(rule, "2026-03-15")).toEqual({
      dates: ["2026-01-01", "2026-02-01"],
      next: "2026-03-01",
    });
  });

  it("returns nothing when not yet due", () => {
    const rule = {
      next_date: "2026-05-01",
      interval: "daily",
      interval_count: 1,
      end_date: null,
    } as const;
    expect(dueOccurrences(rule, "2026-03-15")).toEqual({ dates: [], next: "2026-05-01" });
  });
});

describe("missedOccurrences", () => {
  const rule = {
    start_date: "2026-01-01",
    next_date: "2026-04-01",
    end_date: null,
    interval: "monthly",
    interval_count: 1,
  } as const;

  it("returns scheduled dates never posted, before next_date", () => {
    const posted = new Set(["2026-01-01", "2026-03-01"]);
    expect(missedOccurrences(rule, "2026-01-01", "2026-03-31", posted)).toEqual(["2026-02-01"]);
  });

  it("respects the from bound and excludes dates at/after next_date", () => {
    expect(missedOccurrences(rule, "2026-02-01", "2026-12-31", new Set())).toEqual([
      "2026-02-01",
      "2026-03-01",
    ]);
  });

  it("stops at end_date", () => {
    const r = { ...rule, end_date: "2026-02-15" };
    expect(missedOccurrences(r, "2026-01-01", "2026-03-31", new Set())).toEqual([
      "2026-01-01",
      "2026-02-01",
    ]);
  });

  it("returns nothing when everything was posted", () => {
    const posted = new Set(["2026-01-01", "2026-02-01", "2026-03-01"]);
    expect(missedOccurrences(rule, "2026-01-01", "2026-03-31", posted)).toEqual([]);
  });
});

describe("forecast", () => {
  const rule = {
    start_date: "2026-01-01",
    next_date: "2026-01-01",
    end_date: null,
    interval: "monthly",
    interval_count: 1,
  } as const;

  it("lists occurrences inside the window", () => {
    expect(forecast(rule, "2026-02-01", "2026-04-30")).toEqual([
      "2026-02-01",
      "2026-03-01",
      "2026-04-01",
    ]);
  });

  it("stops at end_date", () => {
    expect(forecast({ ...rule, end_date: "2026-02-15" }, "2026-01-01", "2026-06-30")).toEqual([
      "2026-01-01",
      "2026-02-01",
    ]);
  });
});
