-- Manual project ordering (Settings → Projects). 0 for every pre-existing row, so the
-- effective order stays `created` until the user first reorders.
ALTER TABLE project ADD COLUMN sort_order REAL NOT NULL DEFAULT 0;
