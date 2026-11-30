import { UNASSIGNED } from "./presets";
import { convertAmount } from "./money";
import { splitShares } from "./split";
import type { EntryProjectRow, EntryRow, ProjectRow } from "./types";

export interface PnL {
  income: number;
  expense: number;
  net: number;
  /** category id → expense+income magnitude (signed net per category) */
  byCategory: Record<string, number>;
  /** 'YYYY-MM' → signed totals */
  byMonth: Record<string, { income: number; expense: number }>;
}

export interface DashboardData {
  income: number;
  expense: number;
  net: number;
  byProject: Map<string, PnL>;
  byCategory: Record<string, number>;
  byMonth: Record<string, { income: number; expense: number }>;
  activeProjects: number;
}

function emptyPnL(): PnL {
  return { income: 0, expense: 0, net: 0, byCategory: {}, byMonth: {} };
}

interface EntryShare {
  project: string;
  amount: number;
  entry: EntryRow;
}

/**
 * Per-entry effective amount in primary currency (override wins, then FX via USD pivot),
 * distributed across the entry's project splits by normalized weights. Entries without
 * splits land in the {@link UNASSIGNED} bucket.
 */
function shareEntries(
  entries: EntryRow[],
  splits: EntryProjectRow[],
  rates: Record<string, number>,
  primary: string,
): EntryShare[] {
  const byEntry = new Map<string, EntryProjectRow[]>();
  for (const s of splits) {
    const list = byEntry.get(s.entry);
    if (list) list.push(s);
    else byEntry.set(s.entry, [s]);
  }
  const out: EntryShare[] = [];
  for (const e of entries) {
    const effective = convertAmount(
      e.amount,
      e.currency,
      primary,
      rates,
      e.amount_primary_override,
    );
    const es = byEntry.get(e.id);
    if (!es || es.length === 0) {
      out.push({ project: UNASSIGNED, amount: effective, entry: e });
      continue;
    }
    const shares = splitShares(
      effective,
      es.map((s) => s.weight),
    );
    es.forEach((s, i) => out.push({ project: s.project, amount: shares[i]!, entry: e }));
  }
  return out;
}

function accumulate(pnl: PnL, share: EntryShare): void {
  const cat = share.entry.category ?? UNASSIGNED;
  const month = share.entry.occurred_on.slice(0, 7);
  const signed = share.entry.type === "income" ? share.amount : -share.amount;
  if (share.entry.type === "income") pnl.income += share.amount;
  else pnl.expense += share.amount;
  pnl.net += signed;
  pnl.byCategory[cat] = (pnl.byCategory[cat] ?? 0) + signed;
  const m = (pnl.byMonth[month] ??= { income: 0, expense: 0 });
  if (share.entry.type === "income") m.income += share.amount;
  else m.expense += share.amount;
}

export function computeProjectPnL(
  entries: EntryRow[],
  splits: EntryProjectRow[],
  rates: Record<string, number>,
  primary: string,
): Map<string, PnL> {
  const map = new Map<string, PnL>();
  for (const share of shareEntries(entries, splits, rates, primary)) {
    const pnl = map.get(share.project) ?? emptyPnL();
    accumulate(pnl, share);
    map.set(share.project, pnl);
  }
  return map;
}

export function computeDashboard(
  entries: EntryRow[],
  splits: EntryProjectRow[],
  projects: ProjectRow[],
  rates: Record<string, number>,
  primary: string,
): DashboardData {
  const byProject = computeProjectPnL(entries, splits, rates, primary);
  const totals = emptyPnL();
  for (const pnl of byProject.values()) {
    totals.income += pnl.income;
    totals.expense += pnl.expense;
    totals.net += pnl.net;
    for (const [cat, v] of Object.entries(pnl.byCategory))
      totals.byCategory[cat] = (totals.byCategory[cat] ?? 0) + v;
    for (const [month, v] of Object.entries(pnl.byMonth)) {
      const m = (totals.byMonth[month] ??= { income: 0, expense: 0 });
      m.income += v.income;
      m.expense += v.expense;
    }
  }
  return {
    income: totals.income,
    expense: totals.expense,
    net: totals.net,
    byProject,
    byCategory: totals.byCategory,
    byMonth: totals.byMonth,
    activeProjects: projects.filter((p) => p.status === "active").length,
  };
}

export type BudgetState = "ok" | "over" | "none";

export function budgetState(project: ProjectRow, pnl: PnL | undefined): BudgetState {
  if (project.budget_amount == null) return "none";
  return (pnl?.expense ?? 0) > project.budget_amount ? "over" : "ok";
}

export type Signal = "profitable" | "unprofitable" | "break-even";

export function signal(net: number): Signal {
  if (net > 0) return "profitable";
  if (net < 0) return "unprofitable";
  return "break-even";
}
