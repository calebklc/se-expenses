import type { ProjectRow } from "@/lib/types";

type Ordered = Pick<ProjectRow, "sort_order">;

/**
 * The one project ordering used by every list and picker. Rows the user never moved all
 * share `sort_order` 0, and `Array.sort` is stable, so they keep the order the API returns
 * (newest first) until an explicit move normalises the column to 0..n-1.
 */
export function sortProjects<T extends Ordered>(projects: readonly T[]): T[] {
  return [...projects].sort((a, b) => a.sort_order - b.sort_order);
}

/** Append a new project after everything already ordered. */
export function nextSortOrder(projects: readonly Ordered[]): number {
  return projects.reduce((max, p) => Math.max(max, p.sort_order), 0) + 1;
}
