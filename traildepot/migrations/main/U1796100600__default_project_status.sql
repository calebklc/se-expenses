-- Per-user default status for newly created projects.
ALTER TABLE user_settings
  ADD COLUMN default_project_status TEXT NOT NULL DEFAULT 'active'
  CHECK (default_project_status IN ('active', 'paused', 'archived'));
