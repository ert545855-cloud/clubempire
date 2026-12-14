-- Versioned live settings: one draft, one version under test (admins only) and one live version.
CREATE TABLE IF NOT EXISTS dynasty.live_config_versions(
 id bigserial PRIMARY KEY,
 status text NOT NULL CHECK(status IN ('draft','testing','live','archived')),
 config jsonb NOT NULL,
 note text NOT NULL DEFAULT '',
 created_by uuid REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 published_by uuid REFERENCES dynasty.users(id),
 published_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS live_config_one_per_stage ON dynasty.live_config_versions(status) WHERE status IN ('draft','testing','live');
ALTER TABLE dynasty.live_config_versions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.live_config_versions FROM PUBLIC;
