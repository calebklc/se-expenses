# Self-hosting

Run SE Expenses in production on your own hardware. The entire app — API, auth, SQLite
database and the SPA — is served by one [Trailbase](https://trailbase.io) binary. Pick one of
the paths below.

## What you need

- Docker + the Compose plugin (recommended), **or** a Linux host with the `trail` binary for a
  bare-metal deploy.
- A hostname and (for public use) a TLS certificate. Trailbase terminates HTTP; put it behind a
  reverse proxy for HTTPS.
- ~50 MB RAM at idle; SQLite on a local disk. There are no external services or daemons.

Data lives in the depot directory (`traildepot/` in this repo). Two subdirectories matter for
durability:

| Path                          | Contents                                         | Must persist?                |
| ----------------------------- | ------------------------------------------------ | ---------------------------- |
| `traildepot/data/`            | The SQLite database (all your entries).          | **Yes** — this is your data. |
| `traildepot/secrets/`         | JWT signing keys. Losing them logs everyone out. | **Yes** — back it up.        |
| `traildepot/wasm/`            | Compiled guest (`component.wasm`).               | No — rebuilt from source.    |
| `traildepot/config.textproto` | App config + ACLs.                               | Yes — it's in git.           |

---

## Option A — Docker Compose (recommended)

`docker-compose.yml` builds a multi-stage image: the frontend and WASM guest are compiled in a
Node stage, then only the static SPA (`/app/public`) and the depot are copied into the final
`trailbase/trailbase:0.37.2` image, which serves both on port **4000**.

```sh
docker compose up --build -d
```

Open <http://localhost:4000> → **Register** → start adding projects.

The `Dockerfile` runs the guest build (`pnpm --filter guest build`) and the SPA build
(`pnpm build`) internally, so a clone of this repo plus Docker is all you need. No Node, pnpm or
`trail` on the host.

### Changing the port

The host port is parameterized:

```sh
SE_EXPENSES_PORT=8080 docker compose up --build -d
# or in a .env file next to docker-compose.yml:
#   SE_EXPENSES_PORT=8080
```

The container always listens on 4000 internally; only the published host port changes.

### Persisting data as bind mounts

The provided compose file uses **named volumes** (`traildepot-data`, `traildepot-secrets`), which
survive rebuilds and are the least-effort option. If you'd rather keep files under a directory
you control (easier backups, visible paths), switch to bind mounts:

```yaml
services:
  app:
    build: .
    ports:
      - "${SE_EXPENSES_PORT:-4000}:4000"
    volumes:
      - /srv/se-expenses/data:/app/traildepot/data
      - /srv/se-expenses/secrets:/app/traildepot/secrets
    restart: unless-stopped
```

```sh
sudo mkdir -p /srv/se-expenses/{data,secrets}
sudo chown -R 1000:1000 /srv/se-expenses   # matches the container's `trailbase` uid
```

### Upgrades

```sh
git pull
docker compose up --build -d   # rebuilds; pending migrations run automatically on boot
```

Migrations are forward-only and applied at startup. Back up `data/` first (see
[Backup & restore](#backup--restore)) and review new files under
`traildepot/migrations/main/`. To roll back you restore the pre-upgrade backup — there is no
down-migration.

---

## Option B — Bare-metal binary

No Docker? Build the artifacts yourself and hand them to the `trail` binary.

```sh
# 1. Build the SPA and the WASM guest
pnpm install
pnpm --filter guest build          # → traildepot/wasm/component.wasm
pnpm build                         # → dist/client (SPA shell: index.html)

# 2. Run — Trailbase serves the API AND the built SPA on one origin
trail --depot traildepot run \
  --address 0.0.0.0:4000 \
  --public-dir dist/client \
  --spa
```

- `--public-dir dist/client --spa` serves the static build and returns `index.html` for
  extensionless routes, so deep links like `/projects/abc` work.
- The same `traildepot/` from this repo carries config + migrations, so data and schema match the
  Docker path exactly. You can later switch between the two, as long as you preserve `data/` and
  `secrets/`.

### systemd unit

Drop this in `/etc/systemd/system/se-expenses.service` for a managed, on-boot service:

```ini
[Unit]
Description=SE Expenses (Trailbase)
After=network.target

[Service]
Type=simple
User=se
Group=se
WorkingDirectory=/opt/se-expenses
# --public-url is a GLOBAL flag: it goes before `run`, next to --depot.
ExecStart=/usr/local/bin/trail --depot /opt/se-expenses/traildepot \
  --public-url https://expenses.example.com \
  run --address 127.0.0.1:4000 --public-dir /opt/se-expenses/dist/client --spa
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
```

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now se-expenses
sudo journalctl -u se-expenses -f
```

Bind to `127.0.0.1` and let the reverse proxy terminate TLS on 443 — don't expose the app port
directly.

---

## TLS / reverse proxy

Trailbase listens over plain HTTP; terminate TLS in front of it. Caddy is the shortest path
(manages Let's Encrypt certs automatically):

```caddyfile
expenses.example.com {
    reverse_proxy 127.0.0.1:4000
}
```

With nginx, proxy to the app and pass the real host/scheme so auth redirects and cookies are
issued for the public origin:

```nginx
server {
    listen 443 ssl http2;
    server_name expenses.example.com;
    ssl_certificate     /etc/letsencrypt/live/expenses.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/expenses.example.com/privkey.pem;

    location / {
        proxy_pass         http://127.0.0.1:4000;
        proxy_set_header   Host              $host;
        proxy_set_header   X-Real-IP         $remote_addr;
        proxy_set_header   X-Forwarded-For   $proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto $scheme;
    }
}
```

Whatever the proxy, tell Trailbase its **public URL** so it never mints `localhost` links:

- CLI flag `--public-url https://expenses.example.com` — a **global** flag, so it goes before the
  `run` subcommand: `trail --depot traildepot --public-url … run …`.
- and/or `site_url: "https://expenses.example.com"` in `traildepot/config.textproto`.

See [Configuration reference](configuration.md) for both.

---

## First run: admin bootstrap

The Trailbase admin dashboard is at **`/_/admin`** — a separate system for DB ops, _not_ app
users. On first start it prints an admin email + password to the log/console. Sign in there to
inspect tables, run queries, or manage the schema. For day-to-day app administration there is
also the `trail` CLI (`trail admin`, `trail user`) — see the
[Configuration reference](configuration.md).

If you miss the printed credentials, recover admin access from the CLI. There is no `admin create`:
add (or reuse) a user, then **promote** them:

```sh
trail --depot traildepot user add admin@example.com 'a-strong-password'   # new verified user
trail --depot traildepot admin promote admin@example.com                  # grant admin (email|username|uuid)
trail --depot traildepot admin list                                       # who is admin
trail --depot traildepot user change-password admin@example.com 'new-pass' # rotate a password
```

(An already-registered app user just needs the `admin promote` step.)

> Hardening tip: if the app is public but you don't want the admin UI exposed, front `/_/admin`
> with proxy auth / IP allow-listing, or move it to a separate bound address with
> `--admin-address`.

App accounts (username + password) register through the web UI at `/register`. Anyone who can
reach the site can self-register by default — expected for a personal/small-team tool, but gate
it with your proxy (auth, allow-list, or just don't publish `/register`) if that matters to you.

---

## Switching to email auth (optional)

The default is `ONLY_USERNAME` so self-hosting needs no SMTP: you register a username, you're in.
To require verified email addresses instead, edit `traildepot/config.textproto`:

```textproto
auth {
  user_identifier: ONLY_EMAIL
}
email {
  smtp_host: "smtp.example.com"
  smtp_port: 587
  smtp_username: "apikey"
  smtp_password: "<smtp password>"
  smtp_encryption: SMTP_ENCRYPTION_STARTTLS   # also: SMTP_ENCRYPTION_TLS | _NONE
  sender_name: "SE Expenses"
  sender_address: "no-reply@example.com"
}
```

Restart, then rebuild the SPA if you want the register/login forms to take an email. Trailbase
sends verification/reminder/reset mail, so SMTP must work before users can sign in. Test delivery
with `trail --depot traildepot email --to you@example.com --subject hi --body hello`. Full field list:
[Configuration reference](configuration.md).

---

## Backup & restore

Everything important is in the depot's `data/` and `secrets/`. Trailbase has a first-party snapshot
command — `backups trigger` writes a timestamped snapshot into `<depot>/backups/` (a consistent
copy of the SQLite DB + metadata):

```sh
trail --depot traildepot backups trigger      # create a snapshot
trail --depot traildepot backups list         # show available timestamps
```

Or, for a cold copy, stop the service and copy the two directories. **Always back up `secrets/`
alongside `data/`** — the DB is useless without the matching signing keys, and losing them forces
every user to re-authenticate (or resets sessions).

Restore by timestamp (from the target depot's `backups/`):

```sh
# stop the app first
trail --depot traildepot backups restore <TIMESTAMP>
```

Keep snapshots off-box: copy `<depot>/backups/*.zip` to your backup store after each `trigger`.

A minimal cron for a nightly snapshot plus copying it off the app directory:

```cron
0 3 * * * /usr/local/bin/trail --depot /opt/se-expenses/traildepot backups trigger && \
  cp -u /opt/se-expenses/traildepot/backups/*.zip /srv/backups/
```

### Docker volumes

For named volumes, snapshot with a throwaway container:

```sh
docker run --rm -v se-expenses_traildepot-data:/from -v "$PWD":/to alpine \
  tar czf /to/data-backup.tgz -C /from .
```

(Compose prefixes volume names with the project directory, e.g. `se-expenses_traildepot-data`.)

---

## Offline & outbound traffic

The app works offline once loaded — there is a bundled FX-rate snapshot and a curated icon set.
Two features make outbound calls **only when you click them**:

| Feature         | Host                  | Required?                                                     |
| --------------- | --------------------- | ------------------------------------------------------------- |
| "Refresh rates" | `api.frankfurter.dev` | No — bundled snapshot is used otherwise.                      |
| Icon search     | Iconify API           | No — curated icons + manually typed Iconify names still work. |

If your host has no egress, block/ignore those; nothing else about running the app is affected.

---

## Operation checklist

- [ ] Public URL set (`--public-url` **and** `site_url` in config).
- [ ] TLS in front of the app; the app binds `127.0.0.1` / an internal interface.
- [ ] `data/` and `secrets/` on persistent storage, backed up together.
- [ ] Admin creds saved somewhere safe; admin UI restricted if the host is public.
- [ ] `restart: unless-stopped` / systemd `Restart=on-failure` + `enable`d at boot.
- [ ] Migrations reviewed before each upgrade; DB backed up first.
- [ ] Decide on username-only vs email auth (and SMTP if the latter).

---

## Troubleshooting

| Symptom                                       | Likely cause / fix                                                                                                                             |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Guest endpoints 404, `/recurring/*` fails     | `component.wasm` missing — run `pnpm --filter guest build`, then restart.                                                                      |
| Deep link like `/projects/abc` returns 404    | `--spa` not passed, or `--public-dir` wrong. Both are required for SPA routing.                                                                |
| Login works on `localhost` but not the domain | `--public-url` / `site_url` not set to the public origin; auth emails/redirects (and the admin cookie's domain) are minted for the wrong host. |
| "database is locked" under load               | Single-writer SQLite — fine for personal use; keep writes in transactions (already the case) and avoid multiple app instances on one `data/`.  |
| Every user logged out after a restore         | Restored `data/` without the matching `secrets/`. Back them up together.                                                                       |
| Excel shows mojibake for CJK in CSV           | Expected only if the BOM was stripped; the app writes a UTF-8 BOM by design.                                                                   |

Config flags and file references: [Configuration reference](configuration.md).
Design and internals: [Architecture](architecture.md).
