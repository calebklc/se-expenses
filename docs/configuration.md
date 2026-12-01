# Configuration reference

Every knob, in one place. The runtime is the `trail` binary plus the **depot** directory
(`traildepot/` here), which holds config, migrations and data.

## Environment variables

| Variable                                       | Where              | Purpose                                                                                                                                                                                       |
| ---------------------------------------------- | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SE_EXPENSES_PORT`                             | docker-compose     | Host port published to the container's `4000`. Default `4000`.                                                                                                                                |
| `VITE_API_URL`                                 | frontend build/dev | Origin the SPA calls. **Empty/unused in production** (SPA and API share one origin). In dev set it to the backend, e.g. `http://localhost:4100`. Only `VITE_*` vars reach the browser bundle. |
| `DEPOT` / `ADDRESS` / `PUBLIC_URL` / `SPA` / … | CLI mirrors        | Trailbase accepts most `trail run` flags as env vars (see `trail run --help`, e.g. `ADDRESS`, `PUBLIC_URL`, `SPA`).                                                                           |

There are no mandatory secrets in env — signing keys are generated into `traildepot/secrets/` on
first run. (`DASHSCOPE_API_KEY` in `.env` is unrelated to the app; it's a local skill's key and is
git-ignored.)

## CLI flags

Global flags go **before** the subcommand (`trail [GLOBAL] run [RUN FLAGS]`):

```
--depot <DIR>          directory holding config, migrations, data, secrets, wasm (default: ./traildepot)
--public-url <URL>     canonical external URL (auth emails / OAuth redirects); env PUBLIC_URL
```

`trail [global] run [flags]`:

| Flag                         | Env                        | Default          | Meaning                                                                                                              |
| ---------------------------- | -------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| `-a, --address`              | `ADDRESS`                  | `localhost:4000` | Bind address. Use `0.0.0.0:4000` in a container, `127.0.0.1:4000` behind a proxy, or `unix:/path.sock` for a socket. |
| `--public-dir`               | —                          | —                | Static dir to serve (the SPA build, `dist/client`).                                                                  |
| `--spa`                      | `SPA`                      | off              | SPA fallback: serve `index.html` for extensionless routes. Required for client routing; use with `--public-dir`.     |
| `--admin-address`            | `ADMIN_ADDRESS`            | —                | Serve the admin UI/API on a separate address/port (isolate `/_/admin`).                                              |
| `--dev`                      | —                          | off              | Permissive CORS + relaxed settings for local development. Don't use in production.                                   |
| `--cors-allowed-origins`     | —                          | —                | Explicit CORS origins (when you can't use `--dev` but still split front/back ports).                                 |
| `--runtime-extra-components` | `RUNTIME_EXTRA_COMPONENTS` | —                | Extra WASM components beyond `<depot>/wasm/*.wasm` (the guest is loaded automatically from there).                   |
| `--read-only`                | —                          | off              | Serve reads only (maintenance/mirror).                                                                               |
| `--stderr-logging`           | —                          | off              | Log to stderr instead of the default sink.                                                                           |

### The production command (from `Dockerfile`)

```sh
trail --depot /app/traildepot run \
  --address 0.0.0.0:4000 \
  --public-dir /app/public \
  --spa
```

For a real deployment add `--public-url https://your.host` **before** `run` (it's a global flag),
and/or set `site_url` in config.

## `traildepot/config.textproto`

Textproto (protobuf text). Reference shape:

```textproto
server {
  application_name: "SE Expenses"
  site_url: "http://localhost:4000"          # canonical URL; matches --public-url
  enable_record_transactions: true           # allows client.execute(ops, true) atomic batches
}
auth {
  user_identifier: ONLY_USERNAME             # switch to ONLY_EMAIL for email+SMTP auth
}
email { }                                    # SMTP block; see below
jobs { }
record_apis: [ { name: "projects", table_name: "project", ... } ]
```

### `server`

| Field                        | Notes                                                                                                                                    |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `application_name`           | Shown in auth emails / titles.                                                                                                           |
| `site_url`                   | Canonical base URL; keep in sync with `--public-url`.                                                                                    |
| `enable_record_transactions` | **Leave `true`** — entry saves, seeding and the guest rely on transactional `client.execute` batches. Disabling it breaks atomic writes. |

### `auth`

`user_identifier` controls how users sign in:

| Value           | Behaviour                                                                 |
| --------------- | ------------------------------------------------------------------------- |
| `ONLY_USERNAME` | Username + password. **No SMTP required.** Default.                       |
| `ONLY_EMAIL`    | Email + password, with verification — needs a working `email.smtp` block. |

### `email` (only needed for `ONLY_EMAIL`)

Flat fields on the `email` message (Trailbase 0.37.x). With SMTP unset, Trailbase falls back to
the local `sendmail` binary — fine for testing, not for production.

```textproto
email {
  smtp_host: "smtp.gmail.com"
  smtp_port: 465
  smtp_username: "me@example.com"
  smtp_password: "app-password"      # (secret) field, not exported by `schema`
  smtp_encryption: SMTP_ENCRYPTION_TLS
  sender_name: "SE Expenses"
  sender_address: "me@example.com"
}
```

| Field                             | Notes                                                                                    |
| --------------------------------- | ---------------------------------------------------------------------------------------- |
| `smtp_host` / `smtp_port`         | Relay endpoint.                                                                          |
| `smtp_username` / `smtp_password` | Credentials; omit for an open relay.                                                     |
| `smtp_encryption`                 | `SMTP_ENCRYPTION_STARTTLS` (default) \| `SMTP_ENCRYPTION_TLS` \| `SMTP_ENCRYPTION_NONE`. |
| `sender_name` / `sender_address`  | The `From:` on all outgoing mail.                                                        |

Optional overrides: `user_verification_template`, `password_reset_template`,
`change_email_template`, `otp_template` (each `{ subject, body }`).

Test delivery: `trail --depot traildepot email --to you@example.com --subject hi --body hello`.

### `record_apis` — the table allowlist & ACLs

Each entry exposes one table through the Record API and defines who may touch which rows. This
project uses the owner-scoping pattern on every table:

```textproto
record_apis: [
  {
    name: "entries"                  # API collection name
    table_name: "entry"              # backing SQLite table
    acl_authenticated: [READ, CREATE, UPDATE, DELETE]   # what a logged-in user may do at all
    create_access_rule: "_REQ_.user = _USER_.id"        # the submitted row must be yours
    read_access_rule:   "_ROW_.user  = _USER_.id"       # you only see your own rows
    update_access_rule: "_ROW_.user  = _USER_.id"
    delete_access_rule: "_ROW_.user  = _USER_.id"
  },
  ...
]
```

The seven collections: `projects`, `categories`, `entries`, `recurring_rules`,
`currency_rates`, `entry_projects`, `user_settings`.

`entry_projects` tightens **create** so you can't split someone else's entry:

```textproto
create_access_rule: "_REQ_.user = _USER_.id
  AND EXISTS(SELECT 1 FROM entry   WHERE id = _REQ_.entry   AND user = _USER_.id)
  AND EXISTS(SELECT 1 FROM project WHERE id = _REQ_.project AND user = _USER_.id)"
```

If you add a table, **add a matching `record_apis` entry** — an unlisted table is invisible to the
API. These rules are the security boundary; treat changes here like a code change. (Internals:
[Architecture → Security model](architecture.md#security-model).)

## Trailbase CLI (admin)

Admin/user/migration/backup operations use the same `trail` binary. Global flags (`--depot`) come
before the subcommand:

```sh
# Admin dashboard users (separate from app users). No "create": add a user, then promote.
trail --depot traildepot admin list                         # list admins
trail --depot traildepot admin promote  <user>              # user = email | username | uuid
trail --depot traildepot admin demote    <user>
# App users:
trail --depot traildepot user add <email> <password>        # new verified user
trail --depot traildepot user change-password <user> <pass> # rotate a password
trail --depot traildepot user verify / delete / mint / export …
# Migrations:
trail --depot traildepot migration new main <name>          # scaffold U<epoch>__<name>.sql
trail --depot traildepot migration apply                     # apply pending, no server
# Backups (snapshots land in <depot>/backups/):
trail --depot traildepot backups trigger                     # create a snapshot
trail --depot traildepot backups list                        # timestamps
trail --depot traildepot backups restore <TIMESTAMP>
# Schema/introspection:
trail --depot traildepot openapi …                           # export OpenAPI
trail --depot traildepot schema …                            # export JSON Schema
```

## Filesystem layout (depot)

| Path                    | Source                               | Persist?                    |
| ----------------------- | ------------------------------------ | --------------------------- |
| `config.textproto`      | git                                  | yes (edit for config)       |
| `migrations/main/*.sql` | git                                  | yes                         |
| `wasm/component.wasm`   | built by `pnpm --filter guest build` | no                          |
| `data/` (`main.db`, …)  | runtime                              | **yes — your database**     |
| `secrets/`              | runtime (first run)                  | **yes — back up with data** |
| `logs.db`, `session.db` | runtime                              | optional                    |

## Related docs

- [Getting started](getting-started.md)
- [Self-hosting](self-hosting.md)
- [Architecture](architecture.md)
