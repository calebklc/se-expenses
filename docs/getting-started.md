# Getting started

Development setup, the daily loop, and how the repo is laid out. For deploying a public
instance, see [Self-hosting](self-hosting.md).

## Prerequisites

| Tool    | Minimum | Notes                                                                                                                                                                             |
| ------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Node.js | 22+     | The Docker build uses `node:22-slim`.                                                                                                                                             |
| pnpm    | 9+      | Workspace with two packages: the SPA (`.`) and the WASM guest (`guest/`).                                                                                                         |
| `trail` | 0.37.x  | Trailbase server + CLI. Grab the binary from the [Trailbase downloads page](https://trailbase.io) or `trailbase_x86_64_linux.zip` from GitHub releases and put it on your `PATH`. |

Check your `trail` version once installed:

```sh
trail --version   # e.g. trail v0.37.2
```

## Install

```sh
pnpm install
```

## Run the dev loop

The frontend and backend run as two processes during development.

```sh
# terminal 1 — backend on :4100 (--dev = permissive CORS for the :3000 SPA)
trail --depot traildepot run --dev --address 127.0.0.1:4100

# terminal 2 — frontend on :3000, pointed at the backend
VITE_API_URL=http://localhost:4100 pnpm dev
```

Open <http://localhost:3000> and click **Register** to create your first account. Auth is
username + password — there is no email verification in the default config, so registration
signs you straight in.

Why two ports in dev? The SPA talks directly to the Trailbase origin over XHR. In dev they're
separate (Vite on 3000, `trail` on 4100) so you get hot reload; in production a single `trail`
binary serves both the API and the built SPA from one origin, so no CORS config is needed.

### Migrations and the guest

- **Migrations** live in `traildepot/migrations/main/`. `trail` applies them automatically on
  startup, so a fresh depot boots with the full schema. Scaffold a new file with
  `trail --depot traildepot migration new main <name>` (writes `U<epoch>__<name>.sql`; `trail
  migration apply` runs pending migrations without starting the server).
- **The WASM guest** (`guest/`) powers server-side recurring posting and the
  `/recurring/post` and `/recurring/backfill` endpoints. It is compiled to
  `traildepot/wasm/component.wasm`, which is **git-ignored** — you must build it before `trail`
  can load it:

  ```sh
  pnpm --filter guest build
  ```

  Rebuild it whenever you edit `guest/src/index.ts`, then restart `trail`. (If the file is
  missing, `trail` runs the API and serves the SPA fine, but the recurring endpoints 404.)

## Scripts

| Command                     | What it does                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------- |
| `pnpm dev`                  | Vite dev server on :3000.                                                               |
| `pnpm build`                | `vite build && tsc --noEmit` → static SPA in `dist/client` (entry `index.html`).        |
| `pnpm preview`              | Serve the last production build locally.                                                |
| `pnpm test`                 | Vitest domain unit tests (FX, splits, P&L, recurring date math, CSV, project ordering). |
| `pnpm lint`                 | `oxlint`.                                                                               |
| `pnpm fmt`                  | `oxfmt` (write).                                                                        |
| `pnpm check`                | `tsc --noEmit` + `oxlint --quiet` + `oxfmt --check` — run this before committing.       |
| `pnpm --filter guest build` | Compile the WASM guest into the depot.                                                  |

A pre-commit hook ([lefthook](../lefthook.yml)) runs lint + format on staged files, and a
pre-push hook runs `pnpm build`. Enable the hooks once after cloning:

```sh
pnpm exec lefthook install
```

Skip a hook in an emergency with `git commit --no-verify`.

## Project layout

```
.
├── src/                     # SPA (TanStack Start + React 19)
│   ├── routes/              # file-based router; authed pages under _authed/
│   ├── components/          # feature components + ui/ (shadcn on Base UI)
│   └── lib/                 # domain logic: money, fx, split, pnl, recurring, csv, queries, trailbase
├── guest/                   # Trailbase WASM guest (TypeScript → component.wasm via jco)
│   └── src/index.ts         # /recurring/post, /recurring/backfill, daily job
├── traildepot/              # Trailbase server data + config (the "depot")
│   ├── config.textproto     # app name, site_url, auth mode, Record API ACLs
│   ├── migrations/main/     # forward-only SQL migrations
│   ├── data/                # SQLite db   — git-ignored (runtime)
│   ├── secrets/             # signing keys — git-ignored (runtime)
│   └── wasm/                # component.wasm — git-ignored (built)
├── public/                  # icons, manifest, OG image
├── Dockerfile               # multi-stage: build SPA + guest → trailbase runtime image
└── docker-compose.yml       # one-service deploy with named volumes
```

The route map:

| Route                  | Screen                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------ |
| `/login`, `/register`  | Auth (username + password).                                                                            |
| `/`                    | Redirects to `/dashboard`.                                                                             |
| `/dashboard`           | All-time totals, project ranking, monthly trend, category breakdown.                                   |
| `/projects`            | Project cards (whole card is clickable); create/edit dialog.                                           |
| `/projects/$projectId` | Single-project P&L, monthly trend, category pie, budget state.                                         |
| `/entries`             | Filterable ledger (type, project, category, tag, date range, text search), add/edit/clone, CSV export. |
| `/recurring`           | Recurring rules, "post due", backfill.                                                                 |
| `/settings`            | Tabs: Currency · Exchange rates · Categories · Projects (status/order) · Appearance · Account.         |

## A note on recurring logic

Recurring date math is implemented **twice, on purpose**:

- `guest/src/index.ts` posts entries server-side (the daily job and the manual endpoints).
- `src/lib/recurring.ts` forecasts upcoming/missed dates in the UI so you see what _would_ post.

Both must agree. If you change the schedule math (`advanceDate`, `dueOccurrences`,
`missedOccurrences`), change both and keep the unit tests in `src/lib/recurring.test.ts` green.

## Testing changes

Static checks and unit tests cover the domain logic:

```sh
pnpm check   # types + lint + format
pnpm test    # domain unit tests
```

There are no end-to-end tests; exercise UI flows by hand against the dev loop above. For a
backend/guest change, rebuild the guest and hit the endpoint:

```sh
pnpm --filter guest build
# restart trail, then call it with a JWT for a logged-in user
# (grab the token from the browser's localStorage key `se-expenses-tokens`):
curl -s -X POST http://localhost:4100/recurring/post \
  -H "Authorization: Bearer <jwt>"   # → {"posted":N}
```

## Next step

Ready to run it for real? → [Self-hosting](self-hosting.md).
