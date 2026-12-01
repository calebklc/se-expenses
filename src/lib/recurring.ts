export type Interval = "daily" | "weekly" | "monthly" | "yearly";

interface IntervalRule {
  interval: Interval;
  interval_count: number;
}
interface OccurrenceRule extends IntervalRule {
  next_date: string;
  end_date: string | null;
}
interface ForecastRule extends OccurrenceRule {
  start_date: string;
}

function isoFromMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function daysInMonth(year: number, month1: number): number {
  // Date.UTC(year, month1, 0) is the last day of month `month1` (1-based).
  return new Date(Date.UTC(year, month1, 0)).getUTCDate();
}

function fmtDate(y: number, m1: number, d: number): string {
  return `${y}-${String(m1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/**
 * Advance a UTC ISO date ('YYYY-MM-DD') by `count` intervals. Month/year ends clamp to
 * the target month's last day (Jan 31 → Feb 28/29; Feb 29 → Feb 28 in non-leap years).
 * Mirrors guest/src/index.ts — keep both in sync.
 */
export function advanceDate(iso: string, interval: Interval, count: number): string {
  if (interval === "daily") {
    return isoFromMs(Date.parse(`${iso}T00:00:00Z`) + count * 86400000);
  }
  if (interval === "weekly") {
    return isoFromMs(Date.parse(`${iso}T00:00:00Z`) + count * 7 * 86400000);
  }
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  if (interval === "monthly") {
    const total = y * 12 + (m - 1) + count;
    const ty = Math.floor(total / 12);
    const tm = (total % 12) + 1;
    return fmtDate(ty, tm, Math.min(d, daysInMonth(ty, tm)));
  }
  const ty = y + count;
  return fmtDate(ty, m, Math.min(d, daysInMonth(ty, m)));
}

/** Occurrences from the rule's next_date up to and including `asOf`, plus the new next_date. */
export function dueOccurrences(
  rule: OccurrenceRule,
  asOf: string,
): { dates: string[]; next: string } {
  let next = rule.next_date;
  const dates: string[] = [];
  while (next <= asOf && (rule.end_date == null || next <= rule.end_date)) {
    dates.push(next);
    next = advanceDate(next, rule.interval, rule.interval_count);
  }
  return { dates, next };
}

interface BackfillRule extends OccurrenceRule {
  start_date: string;
}

/**
 * Scheduled dates from `fromISO` up to min(next_date, asOf) missing from `posted` —
 * the retro-active "re-add previous entries" set. Mirrors guest/src/index.ts.
 */
export function missedOccurrences(
  rule: BackfillRule,
  fromISO: string,
  asOf: string,
  posted: Set<string>,
): string[] {
  const out: string[] = [];
  let d = rule.start_date;
  for (let guard = 0; d < rule.next_date && d <= asOf && guard < 100_000; guard++) {
    if (d >= fromISO && !posted.has(d) && (rule.end_date == null || d <= rule.end_date)) {
      out.push(d);
    }
    d = advanceDate(d, rule.interval, rule.interval_count);
  }
  return out;
}

/** Scheduled dates falling inside [fromISO, toISO], walking the rule's series from its next occurrence. */
export function forecast(rule: ForecastRule, fromISO: string, toISO: string): string[] {
  const out: string[] = [];
  let d = rule.next_date < rule.start_date ? rule.start_date : rule.next_date;
  // Fast-forward without collecting; bounded so pathological rules can't spin.
  for (let guard = 0; d < fromISO && d <= toISO && guard < 100_000; guard++) {
    d = advanceDate(d, rule.interval, rule.interval_count);
  }
  for (let guard = 0; d <= toISO && guard < 100_000; guard++) {
    if (rule.end_date != null && d > rule.end_date) break;
    if (d >= fromISO) out.push(d);
    d = advanceDate(d, rule.interval, rule.interval_count);
  }
  return out;
}
