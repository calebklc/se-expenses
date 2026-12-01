<div align="center">

# SE Expenses

**Self-hostable, project-centric expense & income tracker for solo entrepreneurs and indie developers.**

Record every expense and income line against the project it belongs to, split shared costs
by weight, automate recurring charges, and see each project's real profit/loss — so you can
decide whether to keep building it or stop.

Single binary + SQLite. No accounts to pay for, no phone-home. Your data stays on your box.

<img src="docs/images/dashboard.png" alt="SE Expenses dashboard" width="920" />

</div>

---

## Why

Most expense trackers are organized around _categories_ or _budgets_. When you're a one-person
software business, the question that actually matters is different: **is this project earning
its keep?** A hosting bill, an LLM plan, a UI kit license and a freelancer invoice all pile up
against a product that may not have sold anything yet.

SE Expenses is built around **projects**. Every entry can be attributed to one or more projects
(share a cost 60/40 across two products, for example), each project carries a status, a budget
and a P&L signal, and the dashboard ranks your projects so the money losers surface first.

## Features

- **Project-centric P&L** — per-project income, expense, net, monthly trend and category
  breakdown; every project tagged **profitable / break-even / unprofitable**.
- **Weighted splits** — one entry spread across projects by weight, normalized at report time.
- **Recurring rules** — daily/weekly/monthly/yearly charges with automatic server-side posting,
  manual "post due now", and backfill of missed occurrences.
- **Multi-currency** — set a primary currency, record entries in any currency, edit FX rates or
  refresh them from Frankfurter. A bundled rate snapshot keeps the app working offline.
- **Over-budget alerts** — optional per-project budget with an explicit over-budget state.
- **CSV export** — filtered entries out to a UTF-8 (BOM) CSV that opens clean in Excel.
- **Icons & colors** — Iconify-backed icon picker and color per project/category/entry.
- **Light / dark / system theme**, fully responsive, installable as a PWA-style web app.
- **Per-user isolation** — every table is owner-scoped by database-level ACL rules; a user can
  only ever read or write their own rows.

## Screenshots

> The instances below are seeded with a fictional indie-dev portfolio so the numbers look real.
> A fresh install starts empty.

**Projects** — every project as a card with its own P&L, profit/loss signal, status and budget
progress. The whole card opens the project.

![Projects](docs/images/projects.png)

**Project detail** — the "keep it or stop it" view: a verdict, income/expense/net, the monthly
trend, a category breakdown and the project's own ledger (note the FX-converted shares of split
entries).

![Project detail](docs/images/project-detail.png)

**Entries** — the full ledger with filters (type, project, category, tag, date range, free-text
search), weighted multi-project splits, per-entry icons and one-click CSV export.

![Entries](docs/images/entries.png)

**Recurring** — daily/weekly/monthly/yearly rules with upcoming-date forecasts, a "post due now"
action, and per-rule auto-post (a nightly job posts those on the server).

![Recurring](docs/images/recurring.png)

**Settings → Exchange rates** — a USD-pivot FX table with flag icons; edit any rate (pins it as
custom) or refresh live values. All totals convert through these.

![Exchange rates](docs/images/settings-rates.png)

**Settings → Categories** — icon-led expense and income categories, seeded from a curated
developer/infra preset list.

![Categories](docs/images/settings-categories.png)

## Tech

[TanStack Start](https://tanstack.com/start) (client-side SPA) +
[Trailbase](https://trailbase.io) (SQLite, auth, Record APIs, WASM guest) with
[shadcn/ui](https://ui.shadcn.com) on Base UI, Tailwind v4 and Recharts. The production
artifact is one Trailbase binary that serves both the API and the built SPA.

## Quickstart (Docker)

The fastest way to run it — one command, single origin on port 4000:

```sh
docker compose up --build
```

Open <http://localhost:4000>, click **Register**, and start adding projects. Your database and
signing keys live in the named `traildepot-data` / `traildepot-secrets` volumes and survive
rebuilds.

If port 4000 is taken:

```sh
SE_EXPENSES_PORT=8080 docker compose up --build
```

## Try it without Docker

Prefer a native backend? Grab the `trail` binary and run the depot directly:

```sh
trail --depot traildepot run --address 127.0.0.1:4000 --public-dir dist/client --spa
```

(Frontend-only development and the full dev workflow are covered in
[Getting started](docs/getting-started.md).)

## Documentation

| Doc                                              | What's in it                                                      |
| ------------------------------------------------ | ----------------------------------------------------------------- |
| [Getting started](docs/getting-started.md)       | Prereqs, dev loop, tests, build, project layout                   |
| [Self-hosting](docs/self-hosting.md)             | Docker, reverse proxy + TLS, email auth, upgrades, backup/restore |
| [Architecture](docs/architecture.md)             | Data model, Record API ACLs, the WASM guest, P&L & FX math        |
| [Configuration reference](docs/configuration.md) | Env vars, CLI flags, `config.textproto`                           |

## Development at a glance

Prereqs: **Node 22+**, **pnpm**, and the **`trail`** binary.

```sh
pnpm install

# terminal 1 — backend on :4100 (--dev = permissive CORS for the :3000 SPA)
trail --depot traildepot run --dev --address 127.0.0.1:4100

# terminal 2 — frontend on :3000, pointed at the backend
VITE_API_URL=http://localhost:4100 pnpm dev
```

Open <http://localhost:3000> and register. Full guide → [docs/getting-started.md](docs/getting-started.md).

| Command                     | What it does                                               |
| --------------------------- | ---------------------------------------------------------- |
| `pnpm dev`                  | Frontend dev server on :3000                               |
| `pnpm test`                 | Domain unit tests (FX, splits, P&L, recurring math, CSV)   |
| `pnpm check`                | `tsc --noEmit` + `oxlint` + `oxfmt --check`                |
| `pnpm build`                | Production build → `dist/client` (SPA shell: `index.html`) |
| `pnpm --filter guest build` | Rebuild the WASM guest → `traildepot/wasm/component.wasm`  |

## Privacy & network behavior

The app is fully self-hosted and works offline. It only reaches out to third parties when you
click, and only for these:

- **FX "Refresh rates"** → [`api.frankfurter.dev`](https://frankfurter.dev) (current USD rates).
- **Icon picker search** → Iconify API (icon metadata).

There is a bundled FX snapshot and curated icon set, so neither call is required to use the app.
No analytics, no telemetry, no phone-home.

## Contributing

Issues and pull requests are welcome. Before opening a PR, run `pnpm check` and `pnpm test` and
make sure both pass. Keep changes focused, and add a unit test when you touch the domain math in
`src/lib/`. See [docs/architecture.md](docs/architecture.md) for the invariants that matter
(especially the guest ↔ `recurring.ts` sync note).

## License

Released under the [MIT License](LICENSE). The bundled `traildepot` configuration and the
`guest/` code are original to this project; the app depends on Trailbase, TanStack, React and
shadcn/ui, each under their own licenses.
