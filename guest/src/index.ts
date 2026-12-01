import { defineConfig, urlSafeBase64Decode } from "trailbase-wasm";
import { HttpHandler, HttpResponse, StatusCode } from "trailbase-wasm/http";
import { JobHandler } from "trailbase-wasm/job";
import { Transaction, query } from "trailbase-wasm/db";

// The guest bypasses Record ACLs, so every statement is scoped by `user` explicitly.

/** UUID string → 16 raw bytes. Accepts hex (dashed or not) and standard or URL-safe base64. */
function uuidBytes(s: string): Uint8Array {
  const hex = s.replace(/-/g, "");
  if (/^[0-9a-fA-F]{32}$/.test(hex)) {
    const out = new Uint8Array(16);
    for (let i = 0; i < 16; i++) {
      out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }
  return urlSafeBase64Decode(s);
}

/** WIT `list<u8>` arrives as a plain number[]; SQLite params must be Uint8Array. */
function toBytes(v: unknown): Uint8Array {
  return v instanceof Uint8Array ? v : Uint8Array.from(v as ArrayLike<number>);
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

/** Advance a UTC ISO date ('YYYY-MM-DD') by `count` intervals (negative steps allowed). Mirrors src/lib/recurring.ts. */
export function advanceDate(iso: string, interval: string, count: number): string {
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
  // yearly
  const ty = y + count;
  return fmtDate(ty, m, Math.min(d, daysInMonth(ty, m)));
}

interface RuleShape {
  next_date: string;
  end_date: string | null;
  interval: string;
  interval_count: number;
}

/** All occurrences from the rule's next_date up to and including `asOf`, plus the new next_date. */
export function dueOccurrences(rule: RuleShape, asOf: string): { dates: string[]; next: string } {
  let next = rule.next_date;
  const dates: string[] = [];
  while (next <= asOf && (rule.end_date == null || next <= rule.end_date)) {
    dates.push(next);
    next = advanceDate(next, rule.interval, rule.interval_count);
  }
  return { dates, next };
}

interface BackfillRule extends RuleShape {
  start_date: string;
}

/**
 * Scheduled dates from `fromISO` up to min(next_date, asOf) missing from `posted`.
 * Mirrors src/lib/recurring.ts `missedOccurrences` — keep both in sync.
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

const RULE_COLUMNS = `id, type, title, icon, category, amount, currency, amount_primary_override,
        interval, interval_count, start_date, next_date, end_date, tags, notes, projects`;

function ruleFromRow(r: unknown[]) {
  return {
    id: toBytes(r[0]),
    type: r[1] as string,
    title: r[2] as string,
    icon: (r[3] as string | null) ?? null,
    category: r[4] == null ? null : toBytes(r[4]),
    amount: r[5] as number,
    currency: r[6] as string,
    override: r[7] as number | null,
    interval: r[8] as string,
    interval_count: Number(r[9]),
    start_date: r[10] as string,
    next_date: r[11] as string,
    end_date: (r[12] as string | null) ?? null,
    tags: r[13] as string,
    notes: r[14] as string | null,
    projects: r[15] as string,
  };
}

type Rule = ReturnType<typeof ruleFromRow>;

/** Insert one entry (+ its project splits) per date inside `tx`. */
function insertDates(tx: Transaction, uid: Uint8Array, rule: Rule, dates: string[]): void {
  const splits = (JSON.parse(rule.projects) as { project: string; weight: number }[]).map((s) => ({
    project: uuidBytes(s.project),
    weight: s.weight,
  }));
  for (const d of dates) {
    const entryRows = tx.query(
      `INSERT INTO entry (id, user, type, title, icon, category, amount, currency,
                          amount_primary_override, occurred_on, notes, tags, recurring)
       VALUES (uuid_v7(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       RETURNING id`,
      [
        uid,
        rule.type,
        rule.title,
        rule.icon,
        rule.category,
        rule.amount,
        rule.currency,
        rule.override,
        d,
        rule.notes,
        rule.tags,
        rule.id,
      ],
    );
    const entryId = toBytes(entryRows[0]![0]);
    for (const s of splits) {
      tx.query(
        `INSERT INTO entry_project (id, user, entry, project, weight) VALUES (uuid_v7(), ?, ?, ?, ?)`,
        [uid, entryId, s.project, s.weight],
      );
    }
  }
}

/**
 * Post all entries due for `userId` as of `asOf`. Returns the number of entries created.
 * When `onlyAuto` is set, only rules with auto_post=1 are considered.
 */
async function postDue(
  userId: string | Uint8Array,
  asOf: string,
  onlyAuto: boolean,
): Promise<number> {
  const uid = typeof userId === "string" ? uuidBytes(userId) : toBytes(userId);
  const rows = await query(
    `SELECT ${RULE_COLUMNS} FROM recurring_rule
     WHERE user = ?${onlyAuto ? " AND auto_post = 1" : ""}`,
    [uid],
  );

  let posted = 0;
  for (const r of rows) {
    const rule = ruleFromRow(r);
    const { dates, next } = dueOccurrences(rule, asOf);
    if (dates.length === 0) continue;

    const tx = new Transaction();
    insertDates(tx, uid, rule, dates);
    tx.query(`UPDATE recurring_rule SET next_date = ?, updated = UNIXEPOCH() WHERE id = ?`, [
      next,
      rule.id,
    ]);
    tx.commit();
    posted += dates.length;
  }
  return posted;
}

/**
 * Re-add missed past occurrences of one rule (dates on its schedule between `from`
 * and min(next_date, asOf) that were never posted). Does not touch next_date.
 */
async function backfill(
  userId: string,
  ruleId: Uint8Array,
  from: string | null,
  asOf: string,
): Promise<number> {
  const uid = uuidBytes(userId);
  const rows = await query(`SELECT ${RULE_COLUMNS} FROM recurring_rule WHERE id = ? AND user = ?`, [
    ruleId,
    uid,
  ]);
  if (rows.length === 0) throw new Error("rule not found");
  const rule = ruleFromRow(rows[0]!);

  const postedRows = await query(`SELECT occurred_on FROM entry WHERE recurring = ? AND user = ?`, [
    rule.id,
    uid,
  ]);
  const posted = new Set(postedRows.map((r) => String(r[0])));
  const missing = missedOccurrences(rule, from ?? rule.start_date, asOf, posted);
  if (missing.length === 0) return 0;

  const tx = new Transaction();
  insertDates(tx, uid, rule, missing);
  tx.commit();
  return missing.length;
}

function decodeBody(req: { body(): Uint8Array | undefined }): unknown {
  const bytes = req.body();
  if (!bytes || bytes.length === 0) return {};
  // Payload is ASCII JSON (ids + ISO dates); TextDecoder may not exist in the guest runtime.
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return JSON.parse(s);
}

export const config = defineConfig({
  httpHandlers: [
    HttpHandler.post("/recurring/post", async (req) => {
      const u = req.user();
      if (!u) {
        return HttpResponse.status(StatusCode.UNAUTHORIZED, "auth required");
      }
      const asOf = String((await query("SELECT date('now')", []))[0]![0]);
      const posted = await postDue(u.id, asOf, false);
      return HttpResponse.json({ posted: posted });
    }),
    HttpHandler.post("/recurring/backfill", async (req) => {
      const u = req.user();
      if (!u) {
        return HttpResponse.status(StatusCode.UNAUTHORIZED, "auth required");
      }
      let body: { rule?: string; from?: string };
      try {
        body = decodeBody(req) as { rule?: string; from?: string };
      } catch {
        return HttpResponse.status(StatusCode.BAD_REQUEST, "invalid json body");
      }
      if (!body.rule) {
        return HttpResponse.status(StatusCode.BAD_REQUEST, "rule required");
      }
      const asOf = String((await query("SELECT date('now')", []))[0]![0]);
      try {
        const added = await backfill(u.id, uuidBytes(body.rule), body.from ?? null, asOf);
        return HttpResponse.json({ added: added });
      } catch (e) {
        return HttpResponse.status(StatusCode.NOT_FOUND, String(e));
      }
    }),
  ],
  jobHandlers: [
    new JobHandler("post-recurring", "@daily", async () => {
      const asOf = String((await query("SELECT date('now')", []))[0]![0]);
      const users = await query("SELECT DISTINCT user FROM recurring_rule WHERE auto_post = 1", []);
      for (const [uid] of users) {
        if (uid) await postDue(uid as Uint8Array, asOf, true);
      }
    }),
  ],
});

// jco maps the world's exports from these named bindings.
export const incomingHandler = config.incomingHandler;
export const initEndpoint = config.initEndpoint;
export const sqliteFunctionEndpoint = config.sqliteFunctionEndpoint;
