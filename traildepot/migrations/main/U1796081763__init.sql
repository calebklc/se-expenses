-- SE Expenses initial schema.
-- All tables STRICT with UUIDv7 BLOB primary keys, scoped to their owner via `user`.

CREATE TABLE project (
  id          BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v7(id)) DEFAULT (uuid_v7()),
  user        BLOB NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  icon        TEXT, -- Iconify name, e.g. "lucide:rocket"
  color       TEXT, -- hex for charts/badges
  status      TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'archived')),
  budget_amount REAL CHECK (budget_amount IS NULL OR budget_amount >= 0), -- in primary currency
  created     INTEGER NOT NULL DEFAULT (UNIXEPOCH()),
  updated     INTEGER NOT NULL DEFAULT (UNIXEPOCH())
) STRICT;

CREATE TABLE category (
  id      BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v7(id)) DEFAULT (uuid_v7()),
  user    BLOB NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  name    TEXT NOT NULL,
  icon    TEXT, -- Iconify name
  kind    TEXT NOT NULL DEFAULT 'expense' CHECK (kind IN ('expense', 'income')),
  created INTEGER NOT NULL DEFAULT (UNIXEPOCH())
) STRICT;

CREATE TABLE recurring_rule (
  id          BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v7(id)) DEFAULT (uuid_v7()),
  user        BLOB NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  title       TEXT NOT NULL,
  category    BLOB REFERENCES category(id) ON DELETE SET NULL,
  amount      REAL NOT NULL CHECK (amount > 0),
  currency    TEXT NOT NULL DEFAULT 'USD',
  amount_primary_override REAL CHECK (amount_primary_override IS NULL OR amount_primary_override >= 0),
  interval    TEXT NOT NULL CHECK (interval IN ('daily', 'weekly', 'monthly', 'yearly')),
  interval_count INTEGER NOT NULL DEFAULT 1 CHECK (interval_count > 0),
  start_date  TEXT NOT NULL,
  next_date   TEXT NOT NULL,
  end_date    TEXT,
  auto_post   INTEGER NOT NULL DEFAULT 0 CHECK (auto_post IN (0, 1)),
  notes       TEXT,
  tags        TEXT NOT NULL DEFAULT '[]' CHECK (is_json(tags)), -- JSON string[]
  projects    TEXT NOT NULL DEFAULT '[]' CHECK (is_json(projects)), -- JSON [{project:id, weight:number}]
  created     INTEGER NOT NULL DEFAULT (UNIXEPOCH()),
  updated     INTEGER NOT NULL DEFAULT (UNIXEPOCH())
) STRICT;

CREATE TABLE entry (
  id          BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v7(id)) DEFAULT (uuid_v7()),
  user        BLOB NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  type        TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  title       TEXT NOT NULL,
  category    BLOB REFERENCES category(id) ON DELETE SET NULL,
  amount      REAL NOT NULL CHECK (amount > 0), -- in entry currency, positive
  currency    TEXT NOT NULL DEFAULT 'USD',
  amount_primary_override REAL CHECK (amount_primary_override IS NULL OR amount_primary_override >= 0),
  occurred_on TEXT NOT NULL, -- ISO 'YYYY-MM-DD' (UTC)
  notes       TEXT,
  tags        TEXT NOT NULL DEFAULT '[]' CHECK (is_json(tags)), -- JSON string[]
  recurring   BLOB REFERENCES recurring_rule(id) ON DELETE SET NULL,
  created     INTEGER NOT NULL DEFAULT (UNIXEPOCH()),
  updated     INTEGER NOT NULL DEFAULT (UNIXEPOCH())
) STRICT;

CREATE TABLE entry_project (
  id      BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v7(id)) DEFAULT (uuid_v7()),
  user    BLOB NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  entry   BLOB NOT NULL REFERENCES entry(id) ON DELETE CASCADE,
  project BLOB NOT NULL REFERENCES project(id) ON DELETE CASCADE,
  weight  REAL NOT NULL DEFAULT 1 CHECK (weight > 0), -- normalized at report time
  UNIQUE (entry, project)
) STRICT;

CREATE TABLE currency_rate (
  id        BLOB PRIMARY KEY NOT NULL CHECK (is_uuid_v7(id)) DEFAULT (uuid_v7()),
  user      BLOB NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  currency  TEXT NOT NULL,
  rate      REAL NOT NULL CHECK (rate > 0), -- units of currency per 1 USD
  is_custom INTEGER NOT NULL DEFAULT 0 CHECK (is_custom IN (0, 1)),
  updated   INTEGER NOT NULL DEFAULT (UNIXEPOCH()),
  UNIQUE (user, currency)
) STRICT;

CREATE TABLE user_settings (
  user             BLOB PRIMARY KEY NOT NULL REFERENCES _user(id) ON DELETE CASCADE,
  primary_currency TEXT NOT NULL DEFAULT 'USD',
  created          INTEGER NOT NULL DEFAULT (UNIXEPOCH()),
  updated          INTEGER NOT NULL DEFAULT (UNIXEPOCH())
) STRICT;

CREATE INDEX idx_entry_user_date ON entry(user, occurred_on);
CREATE INDEX idx_entry_project_entry ON entry_project(entry);
CREATE INDEX idx_entry_project_project ON entry_project(project);
CREATE INDEX idx_recurring_user_next ON recurring_rule(user, next_date);
