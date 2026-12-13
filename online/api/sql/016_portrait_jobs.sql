-- Private worker-only queue for fictional game athlete portraits.
CREATE TABLE IF NOT EXISTS dynasty.portrait_jobs (
 athlete_id uuid PRIMARY KEY REFERENCES dynasty.athletes(id) ON DELETE CASCADE,
 face_seed text NOT NULL UNIQUE,
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','running','ready','failed')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
 lease_until timestamptz,
 lease_token uuid,
 asset_path text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS portrait_jobs_queue ON dynasty.portrait_jobs(status,created_at);
ALTER TABLE dynasty.portrait_jobs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.portrait_jobs FROM PUBLIC;
