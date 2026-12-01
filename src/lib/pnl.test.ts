import { describe, expect, it } from "vitest";
import { budgetState, computeDashboard, computeProjectPnL, signal } from "./pnl";
import { UNASSIGNED } from "./presets";
import type { EntryProjectRow, EntryRow, ProjectRow } from "./types";

const rates = { USD: 1, HKD: 7.8 };

function entry(over: Partial<EntryRow>): EntryRow {
  return {
    id: "e1",
    user: "u",
    type: "expense",
    title: "VPS",
    icon: null,
    category: null,
    amount: 30,
    currency: "USD",
    amount_primary_override: null,
    occurred_on: "2026-03-01",
    notes: null,
    tags: "[]",
    recurring: null,
    created: 0,
    updated: 0,
    ...over,
  };
}

function split(entryId: string, projectId: string, weight = 1): EntryProjectRow {
  return { id: `${entryId}-${projectId}`, user: "u", entry: entryId, project: projectId, weight };
}

function project(over: Partial<ProjectRow>): ProjectRow {
  return {
    id: "p",
    user: "u",
    name: "P",
    description: null,
    icon: null,
    color: null,
    status: "active",
    budget_amount: null,
    sort_order: 0,
    created: 0,
    updated: 0,
    ...over,
  };
}

describe("computeProjectPnL", () => {
  it("distributes a converted $30 expense equally across three projects (HKD primary)", () => {
    const entries = [entry({ id: "e1", category: "cat-vps" })];
    const splits = [split("e1", "A"), split("e1", "B"), split("e1", "C")];
    const pnl = computeProjectPnL(entries, splits, rates, "HKD");
    for (const id of ["A", "B", "C"]) {
      expect(pnl.get(id)!.expense).toBeCloseTo(78, 10);
      expect(pnl.get(id)!.net).toBeCloseTo(-78, 10);
    }
  });

  it("applies a pinned override instead of FX", () => {
    const entries = [entry({ amount_primary_override: 58 })];
    const pnl = computeProjectPnL(entries, [split("e1", "A")], rates, "HKD");
    expect(pnl.get("A")!.expense).toBe(58);
  });

  it("weights splits", () => {
    const entries = [entry({ amount: 100 })];
    const splits = [split("e1", "A", 50), split("e1", "B", 30), split("e1", "C", 20)];
    const pnl = computeProjectPnL(entries, splits, rates, "USD");
    expect(pnl.get("A")!.expense).toBeCloseTo(50, 10);
    expect(pnl.get("B")!.expense).toBeCloseTo(30, 10);
    expect(pnl.get("C")!.expense).toBeCloseTo(20, 10);
  });

  it("buckets unassigned entries", () => {
    const pnl = computeProjectPnL([entry({})], [], rates, "USD");
    expect(pnl.get(UNASSIGNED)!.expense).toBe(30);
  });

  it("nets income against expense per month and category", () => {
    const entries = [
      entry({ id: "e1", occurred_on: "2026-01-05", category: "cat" }),
      entry({ id: "e2", type: "income", amount: 500, occurred_on: "2026-01-20", category: "inc" }),
      entry({ id: "e3", occurred_on: "2026-02-01", category: "cat" }),
    ];
    const splits = [split("e1", "A"), split("e2", "A"), split("e3", "A")];
    const pnl = computeProjectPnL(entries, splits, rates, "USD")!;
    const a = pnl.get("A")!;
    expect(a.income).toBe(500);
    expect(a.expense).toBe(60);
    expect(a.net).toBe(440);
    expect(a.byMonth["2026-01"]).toEqual({ income: 500, expense: 30 });
    expect(a.byMonth["2026-02"]).toEqual({ income: 0, expense: 30 });
    expect(a.byCategory["cat"]).toBeCloseTo(-60, 10);
    expect(a.byCategory["inc"]).toBe(500);
  });
});

describe("computeDashboard", () => {
  it("aggregates totals, active projects, and per-project P&L", () => {
    const entries = [
      entry({ id: "e1" }),
      entry({ id: "e2", type: "income", amount: 100, occurred_on: "2026-03-02" }),
    ];
    const splits = [split("e1", "A"), split("e1", "B"), split("e2", "A")];
    const projects = [project({ id: "A" }), project({ id: "B", status: "archived" })];
    const dash = computeDashboard(entries, splits, projects, rates, "USD");
    expect(dash.income).toBe(100);
    expect(dash.expense).toBe(30);
    expect(dash.net).toBe(70);
    expect(dash.activeProjects).toBe(1);
    expect(dash.byProject.get("B")!.net).toBeCloseTo(-15, 10);
  });
});

describe("budgetState/signal", () => {
  it("flags over-budget projects", () => {
    const pnl = computeProjectPnL([entry({ amount: 100 })], [split("e1", "A")], {}, "USD").get(
      "A",
    )!;
    expect(budgetState(project({ id: "A", budget_amount: 99 }), pnl)).toBe("over");
    expect(budgetState(project({ id: "A", budget_amount: 100 }), pnl)).toBe("ok");
    expect(budgetState(project({ id: "A" }), pnl)).toBe("none");
  });

  it("maps net to a continue/stop signal", () => {
    expect(signal(1)).toBe("profitable");
    expect(signal(-1)).toBe("unprofitable");
    expect(signal(0)).toBe("break-even");
  });
});
