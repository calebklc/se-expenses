# SE Expenses

Self-hostable, project-centric expense & income tracker for solo entrepreneurs and indie
developers. Record expenses/income per project (with weighted splits and recurring rules),
set a primary currency with editable FX rates, and see each project's profit/loss — so you
can decide whether to keep it or stop.

Built on [Trailbase](https://trailbase.io) (SQLite + auth + Record APIs + WASM guest) and
[TanStack Start](https://tanstack.com/start) (client-side SPA) with shadcn/ui on Base UI.

## Quickstart (Docker)

```sh
docker compose up --build
```

Open <http://localhost:4000>, **Register**, and start adding projects. If port 4000 is taken:

```sh
SE_EXPENSES_PORT=8080 docker compose up --build
```

Your database and signing keys live in the `traildepot-data` / `traildepot-secrets` named
volumes; they survive rebuilds.

## Development

Prereqs: Node 22+, pnpm, and the `trail` binary
([install](https://trailbase.io) or grab `trailbase_x86_64_linux.zip` from GitHub releases).

```sh
pnpm install

# terminal 1 — backend on :4100 (pick any free port; use --dev for permissive CORS)
trail --depot traildepot run --dev --address 127.0.0.1:4100

# terminal 2 — frontend on :3000, pointed at the backend
VITE_API_URL=http://localhost:4100 pnpm dev
```

Open <http://localhost:3000> and register. The SPA talks directly to the Trailbase origin;
in production both are served by the same `trail` binary on port 4000.

Useful commands:

| Command                     | What                                                       |
| --------------------------- | ---------------------------------------------------------- |
| `pnpm test`                 | domain unit tests (FX, splits, P&L, recurring math, CSV)   |
| `pnpm check`                | `tsc --noEmit` + `oxlint` + `oxfmt --check`                |
| `pnpm build`                | production build → `dist/client` (SPA shell: `index.html`) |
| `pnpm --filter guest build` | rebuild the WASM guest → `traildepot/wasm/component.wasm`  |

Recurring posting is implemented twice on purpose: the WASM guest (`guest/`) posts entries
server-side, while `src/lib/recurring.ts` forecasts dates in the UI — keep both in sync.

## Self-hosting notes

- Serve TLS via a reverse proxy and point `trail` at the public URL
  (`--public-url https://…`, and set `site_url` in `traildepot/config.textproto`).
- Auth is username + password (`ONLY_USERNAME`); no SMTP needed. To switch to email auth,
  set `user_identifier: ONLY_EMAIL` and configure `email { smtp { … } }`.
- The TrailBase admin dashboard is at `/_/admin` (bootstrap credentials are printed on first
  run); it's for DB ops, separate from app users. Every user only ever sees their own rows —
  enforced by per-table Record API ACL rules.
- Icon search (Iconify) and FX refresh (Frankfurter) need outbound internet; the app itself
  works offline, including a bundled default FX snapshot.
