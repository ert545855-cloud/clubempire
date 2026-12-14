-- Live operations centre: admin roles, richer audit, activity tracking, timed suspensions and cheat flags.
CREATE TABLE IF NOT EXISTS dynasty.admin_roles(
 user_id uuid PRIMARY KEY REFERENCES dynasty.users(id),
 role text NOT NULL CHECK(role IN ('founder','super_admin','game_admin','economy_admin','design_admin','moderator','support','analyst','read_only')),
 granted_by uuid REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
-- Every existing operations admin keeps full rights as founder.
INSERT INTO dynasty.admin_roles(user_id,role) SELECT user_id,'founder' FROM dynasty.ops_admins ON CONFLICT DO NOTHING;
ALTER TABLE dynasty.admin_audit ADD COLUMN IF NOT EXISTS details jsonb;
CREATE INDEX IF NOT EXISTS admin_audit_target ON dynasty.admin_audit(target);
ALTER TABLE dynasty.users ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;
ALTER TABLE dynasty.users ADD COLUMN IF NOT EXISTS suspended_until timestamptz;
CREATE INDEX IF NOT EXISTS users_last_seen ON dynasty.users(last_seen_at);
CREATE TABLE IF NOT EXISTS dynasty.user_activity(
 user_id uuid NOT NULL REFERENCES dynasty.users(id) ON DELETE CASCADE,
 day date NOT NULL,
 PRIMARY KEY(user_id,day)
);
CREATE INDEX IF NOT EXISTS user_activity_day ON dynasty.user_activity(day);
CREATE TABLE IF NOT EXISTS dynasty.user_flags(
 user_id uuid PRIMARY KEY REFERENCES dynasty.users(id),
 note text NOT NULL CHECK(length(note) BETWEEN 3 AND 500),
 flagged_by uuid NOT NULL REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE dynasty.athletes ADD COLUMN IF NOT EXISTS retired_at timestamptz;
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['admin_roles','user_activity','user_flags'] LOOP
 EXECUTE format('ALTER TABLE dynasty.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('REVOKE ALL ON dynasty.%I FROM PUBLIC',t);
END LOOP; END $$;
-- Archived athletes leave every pool: no club and no free-agent sport, only the archive timestamp.
ALTER TABLE dynasty.athletes DROP CONSTRAINT IF EXISTS athlete_owner_state;
ALTER TABLE dynasty.athletes ADD CONSTRAINT athlete_owner_state CHECK((club_id IS NULL AND free_agent_sport IS NOT NULL AND retired_at IS NULL) OR (club_id IS NOT NULL AND free_agent_sport IS NULL AND retired_at IS NULL) OR (club_id IS NULL AND free_agent_sport IS NULL AND retired_at IS NOT NULL));
