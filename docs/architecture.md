# Architecture

How SE Expenses is put together: the two-process runtime model, the data model, the security
boundary, and the domain math. For running it, see [Self-hosting](self-hosting.md).

## Runtime model

```
                    ┌──────────────────────────────────────────┐
   browser  ─────►  │  trail binary (Trailbase)                  │
   (SPA)            │  ├─ static server  /  ← dist/client (--spa)│
                    │  ├─ auth (JWT bearer / tb_auth cookie)     │
                    │  ├─ Record APIs  /api/records/v1/…         │
                    │  ├─ guest endpoints /recurring/post, /backfill
                    │  └─ SQLite   traildepot/data/main.db       │
                    │       ▲                                     │
                    │       │ WASM guest (component.wasm)         │
                    └───────┼─────────────────────────────────────┘
                            │
                        guest/ (TypeScript → jco componentize)
```

- **Frontend** is a TanStack Start app built as a **client-side SPA** (prerendered `index.html`
  shell, then React takes over). There is no server rendering at runtime — the build is static
  files that Trailbase serves and the browser hydrates.
- **Backend** is Trailbase: SQLite + auth + generated **Record APIs** (CRUD over whitelisted
  tables with per-row ACLs) + a **WASM guest** for custom server logic.
- **One origin in production.** The SPA is served by the same binary that exposes the API, so the
  frontend uses relative URLs and there is no CORS. In dev they're split across :3000/:4100.
- The SPA never ships secrets; only `VITE_*` vars reach the bundle, and the only one that matters
  is the API origin. Everything else is per-user data behind the auth cookie.

### Client ↔ server access layer

All reads/writes funnel through `src/lib/`:

- `trailbase.ts` — the `trailbase` `Client`, its URL resolution, and the current-user helper.
- `queries.ts` — TanStack Query hooks (`useProjects`, `useEntries`, `useLedger`,
  `useEntryProjects`, `useCategories`, `useRecurring`, `useRates`, `useSettings`, …) and a shared
  invalidate-all after writes.
- Multi-row writes use `client.execute(ops, true)` — a **transaction**. This powers atomic entry
  saves (entry + its project splits together), first-load seeding, and bulk operations. It's why
  `enable_record_transactions: true` is set in the config.

## Data model

Seven tables, all defined in `traildepot/migrations/main/`. Conventions across every table:

- **`STRICT`** typing; **UUIDv7** `BLOB` primary keys (`DEFAULT (uuid_v7())`, validated by an
  `is_uuid_v7` check) — time-ordered, so index locality is good and IDs sort chronologically.
- Every row carries a **`user`** FK to Trailbase's built-in `_user(id)` with
  **`ON DELETE CASCADE`** — delete an account, all their rows go.
- Unix-second `created` / `updated` via `DEFAULT (UNIXEPOCH())`.

```
_user ──┬── project ──┐
        │             ├── entry_project ── entry ──┬── category
        ├── category ─┘   (weighted split)         │
        ├── recurring_rule ────────────────────────┘  (entry.recurring → rule)
        ├── currency_rate            (USD-pivot FX rates)
        └── user_settings            (primary currency)
```

| Table            | Role                                                | Notable columns                                                                                                                                                                          |
| ---------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `project`        | The core entity you track P&L against.              | `status` (`active`/`paused`/`archived`), `budget_amount` (primary ccy), `icon`, `color`, `sort_order` (manual ordering).                                                                 |
| `category`       | Entry label; drives preset seeding.                 | `kind` (`expense`/`income`), `icon`.                                                                                                                                                     |
| `entry`          | One money line (expense **or** income).             | `type`, `amount` (>0, in `currency`), `currency`, `amount_primary_override`, `occurred_on` (ISO `YYYY-MM-DD`, UTC), `tags` (JSON `string[]`), `recurring` → rule, `category` (SET NULL). |
| `entry_project`  | Many-to-many **split** of an entry across projects. | `weight` (>0, normalized at report time), `UNIQUE(entry, project)`.                                                                                                                      |
| `recurring_rule` | Template for periodic entries.                      | `interval` (`daily`/`weekly`/`monthly`/`yearly`), `interval_count`, `start_date`/`next_date`/`end_date`, `auto_post`, `projects` (JSON `[{project, weight}]`), `tags`.                   |
| `currency_rate`  | Per-user FX table.                                  | `currency`, `rate` (units per **1 USD**), `is_custom`, `UNIQUE(user, currency)`.                                                                                                         |
| `user_settings`  | One row per user.                                   | `primary_currency` (default `USD`).                                                                                                                                                      |

Entries may span **multiple projects** via `entry_project` (weighted split) or none — unsplitt
ed entries roll into an `__unassigned__` bucket for reporting. Amounts are stored as positives in
the entry's own currency; sign is a function of `type` at report time.

### Money is stored as-is, computed at read time

Nothing is denormalized into a base currency on write (beyond an optional
`amount_primary_override`). Conversion happens when the dashboard/compute layer reads rates. This
means changing an FX rate or the primary currency re-renders every total instantly — no
restatement pass.

## Security model

Defense has two layers, and the first is the one that matters:

1. **Per-user row isolation via Record API ACLs** (`traildepot/config.textproto`). Every whitelisted
   table uses the same pattern:

   ```textproto
   create_access_rule: "_REQ_.user = _USER_.id"   # you can only create rows owned by you
   read_access_rule:   "_ROW_.user  = _USER_.id"  # you can only read your own rows
   update_access_rule: "_ROW_.user  = _USER_.id"
   delete_access_rule: "_ROW_.user  = _USER_.id"
   ```

   The rule engine evaluates these server-side per request, so a client can't forge another user's
   rows even by guessing IDs. `entry_projects` adds an extra guard on create: the referenced
   `entry` **and** `project` must also belong to `_USER_.id`, so you can't graft someone else's
   entry into your split table.

2. **Application-level ownership** — the SPA always stamps `user: userId()` on creates and only
   queries its own data, so the UI never even requests foreign rows.

The **WASM guest bypasses Record ACLs** (it runs trusted server code), so it must scope every
statement by `user` itself — and it does: `postDue`/`backfill` take the caller's user id from the
request (`req.user()`) and filter on it in SQL. When adding guest logic, keep that explicit
`WHERE user = ?`; there is no ACL net down there.

Auth is username + password; Trailbase issues a JWT. The SPA's `trailbase` JS client keeps that
token in `localStorage` (`se-expenses-tokens`) and sends it as a bearer header — so an app session
is per-browser and survives a reload. `/_/admin` uses its own operator cookie and is a separate
login, not an app role.

## The WASM guest (`guest/`)

`guest/src/index.ts` is compiled by `jco componentize` (against the `trailbase-wasm` WIT) into
`traildepot/wasm/component.wasm`. It registers:

- **`POST /recurring/post`** — as the signed-in user, materialize every due occurrence up to
  today for **all** their rules.
- **`POST /recurring/backfill`** — for one rule, re-insert missed past occurrences between `from`
  and `next_date` that were never posted.
- **Job `post-recurring` (`@daily`)** — same as `/recurring/post` but only for rules with
  `auto_post = 1`, across all users. This is the "set and forget" path.

Inserts go through a `Transaction`: each occurrence becomes an `entry` plus its `entry_project`
splits, and the rule's `next_date` advances. Date math here is duplicated from (and must match)
`src/lib/recurring.ts` — see the note in [Getting started](getting-started.md).

## Domain math

All pure functions in `src/lib/`, unit-tested in the matching `*.test.ts` files.

### Currency conversion (`money.ts`, `fx.ts`)

Rates are stored **USD-pivot**: `rate` = units of `currency` per 1 USD. Converting an amount from
`from` to `to`:

```
effective = override ?? (amount * rates[to] ?? 1) / (rates[from] ?? 1)
```

- An `amount_primary_override` (a hand-entered primary-currency figure) always wins over FX — for
  when a real bank rate differs from the reference table.
- A **missing rate falls back to 1** (treated like USD); the UI flags that case rather than
  silently zeroing an amount.
- `DEFAULT_RATES` is the bundled snapshot (≈30 currencies) that makes the app work offline;
  "Refresh rates" pulls live values from Frankfurter and updates **non-custom** rows only, so
  manually edited rates (`is_custom = 1`) survive a refresh.

### Weighted splits (`split.ts`)

`splitShares(total, weights)` distributes an entry's effective amount across its projects in
proportion to their weights (weights are normalized, so they needn't sum to 1 or 100). The UI
offers percentage entry and an "even split" helper; `normalizeToHundred` rounds cleanly. Rounding
is applied so shares reconcile to the total.

### P&L (`pnl.ts`)

`computeProjectPnL` walks every entry's project shares, converting each to the primary currency,
and accumulates per project: `income`, `expense`, `net`, a `byCategory` map and a `byMonth`
(`YYYY-MM`) series. `computeDashboard` aggregates that across projects (plus the unassigned
bucket) into all-time totals, the active-project count, and the same category/month breakdowns at
the global level.

Derived badges:

- **Signal** — `signal(net)` → `profitable` / `unprofitable` / `break-even` (≈ zero).
- **Budget** — `budgetState(project, pnl)` → `ok` / `over` / `none`, where `over` means expenses
  exceed `budget_amount`.

### Recurring (`recurring.ts` + guest)

`advanceDate(iso, interval, count)` steps a UTC ISO date, clamping month/day ends (e.g. Jan 31 +
1 month → Feb 28/29). `dueOccurrences` returns all scheduled dates from `next_date` through an
`asOf` date plus the new `next_date`; `missedOccurrences` computes gaps to backfill;
`forecast` projects upcoming dates for the UI. The guest reimplements the same three so
server-side posting and client-side prediction agree — **change both together**.

### CSV export (`csv.ts`)

`entriesToCsv` serializes the _filtered, converted_ ledger; `entriesToCsvBlob` prepends a UTF-8
**BOM** on purpose — Excel otherwise reads BOM-less CSV as the local legacy codepage and garbles
CJK. Values are quoted per RFC 4180.

## Why these choices

- **SQLite + single binary**: trivial self-hosting, no external DB, one file to back up — right
  sized for solo/small-team finance where write concurrency is low.
- **Record APIs over hand-written REST**: CRUD + auth + ACLs come from config, so the backend is
  mostly _policy_ (the textproto) plus a small guest, not a big API surface to maintain.
- **Client-side SPA**: the app is a private tool behind login; server rendering adds little and
  complicates static hosting/`--spa`.
- **UUIDv7**: globally unique without coordination, and roughly time-sorted for better index
  behavior than v4.

## Related docs

- [Getting started](getting-started.md) — dev loop, tests, build.
- [Self-hosting](self-hosting.md) — deploy, TLS, upgrades, backup.
- [Configuration reference](configuration.md) — every knob.
