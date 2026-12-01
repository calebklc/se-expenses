# Changelog

All notable changes to **SE Expenses** are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## 0.1.0 - 2026-12-02

First public release. A self-hostable, project-centric expense & income tracker for solo
entrepreneurs and indie developers: record money against the projects it belongs to, split
shared costs by weight, automate recurring charges, and see each project's real profit/loss —
all in a single Trailbase binary + SQLite, with no external services.

### Added

**Ledger & projects**

- Project-centric P&L: per-project income, expense, net, monthly trend and category breakdown.
- Profit / break-even / unprofitable signal per project, surfaced on cards and the dashboard.
- Weighted multi-project splits with a percentage-based editor; unassigned entries roll into a
  separate bucket for reporting.
- Optional per-project budget with an explicit over-budget alert.
- Project status (`active` / `paused` / `archived`) and manual project ordering.

**Recurring**

- Daily / weekly / monthly / yearly rules with upcoming-date forecasts.
- Server-side auto-post via a nightly WASM-guest job, plus a manual "post due now".
- Backfill of missed past occurrences for a rule.

**Multi-currency**

- Per-user primary currency with a USD-pivot FX table.
- Edit any rate (pins it as custom) or refresh live values from Frankfurter; a bundled snapshot
  keeps the app working offline.
- Flag icons in the exchange-rates table; per-entry currency with an optional primary override.

**Data & UX**

- CSV export of the filtered ledger, written with a UTF-8 BOM so Excel keeps CJK readable.
- Iconify-backed icon picker and deterministic per-category color tones.
- Dark mode with system / light / dark control; responsive layout; installable PWA-style shell.

**Self-hosting & platform**

- Single-binary Docker deploy (`docker compose up`); reverse-proxy/TLS, systemd and bare-metal
  guides; Trailbase backup/restore.
- Username + password auth with per-user row isolation enforced by database-level Record API ACLs.
- Docs: [Getting started](docs/getting-started.md), [Self-hosting](docs/self-hosting.md),
  [Architecture](docs/architecture.md), [Configuration reference](docs/configuration.md), plus
  in-app screenshots.

### Notes for this release

- Recurring date math is implemented twice on purpose — the WASM guest (`guest/`) posts
  server-side while `src/lib/recurring.ts` forecasts in the UI; keep them in sync.
- Storage is single-writer SQLite, sized for personal / small-team use.
- Requires Node 22+, pnpm and the `trail` binary (0.37.x) to build from source, or just Docker.
