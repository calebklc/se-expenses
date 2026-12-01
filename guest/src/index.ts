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

/** Advance a UTC ISO date ('YYYY-MM-DD') by `count` intervals. Mirrors src/lib/recurring.ts. */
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

/** All occurrences from the rule's next_date up to and including `asOf` (UTC ISO dates). */
export function dueOccurrences(rule: RuleShape, asOf: string): { dates: string[]; next: string } {
  let next = rule.next_date;
  const dates: string[] = [];
  while (next <= asOf && (rule.end_date == null || next <= rule.end_date)) {
    dates.push(next);
    next = advanceDate(next, rule.interval, rule.interval_count);
  }
  return { dates, next };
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
    `SELECT id, type, title, icon, category, amount, currency, amount_primary_override,
            interval, interval_count, next_date, end_date, tags, notes, projects
     FROM recurring_rule
     WHERE user = ?${onlyAuto ? " AND auto_post = 1" : ""}`,
    [uid],
  );

  let posted = 0;
  for (const r of rows) {
    const rule = {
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
      next_date: r[10] as string,
      end_date: (r[11] as string | null) ?? null,
      tags: r[12] as string,
      notes: r[13] as string | null,
      projects: r[14] as string,
    };
    const { dates, next } = dueOccurrences(rule, asOf);
    if (dates.length === 0) continue;

    const splits = (JSON.parse(rule.projects) as { project: string; weight: number }[]).map(
      (s) => ({
        project: uuidBytes(s.project),
        weight: s.weight,
      }),
    );

    const tx = new Transaction();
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
      posted++;
    }
    tx.query(`UPDATE recurring_rule SET next_date = ?, updated = UNIXEPOCH() WHERE id = ?`, [
      next,
      rule.id,
    ]);
    tx.commit();
  }
  return posted;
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
