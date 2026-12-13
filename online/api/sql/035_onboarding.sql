-- First-run guide: only skip and completion are stored; step progress comes from game data.
CREATE TABLE IF NOT EXISTS dynasty.onboarding(
 user_id uuid PRIMARY KEY REFERENCES dynasty.users(id),
 skipped_at timestamptz,
 completed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE dynasty.onboarding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.onboarding FROM PUBLIC;
