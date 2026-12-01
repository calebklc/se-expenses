-- Optional per-entry / per-rule icon (Iconify name), shown in the ledger.

ALTER TABLE entry ADD COLUMN icon TEXT;
ALTER TABLE recurring_rule ADD COLUMN icon TEXT;
