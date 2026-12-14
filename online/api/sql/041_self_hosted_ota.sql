-- OTA candidate files are written only by the trusted CI database identity.
-- Public mobile requests read signed manifests through the API, not PostgREST.
CREATE TABLE IF NOT EXISTS dynasty.ota_identity (
 id smallint PRIMARY KEY CHECK(id=1), certificate text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dynasty.ota_candidates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 runtime_version text NOT NULL CHECK(runtime_version ~ '^dynasty-[0-9a-f]{32,128}$'),
 platform text NOT NULL CHECK(platform='android'),
 commit_sha text NOT NULL CHECK(commit_sha ~ '^[0-9a-f]{40}$'),
 note text NOT NULL DEFAULT '' CHECK(length(note)<=200),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(runtime_version,platform,commit_sha)
);
CREATE TABLE IF NOT EXISTS dynasty.ota_releases (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 id uuid UNIQUE NOT NULL,
 candidate_id uuid REFERENCES dynasty.ota_candidates(id),
 channel text NOT NULL CHECK(channel IN ('preview','production')),
 runtime_version text NOT NULL CHECK(runtime_version ~ '^dynasty-[0-9a-f]{32,128}$'),
 platform text NOT NULL CHECK(platform='android'),
 operation text NOT NULL CHECK(operation IN ('preview','promote','rollback','embedded')),
 kind text NOT NULL CHECK(kind IN ('manifest','directive')),
 body text NOT NULL, signature text NOT NULL,
 note text NOT NULL, published_by uuid REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='directive')=(candidate_id IS NULL))
);
CREATE INDEX IF NOT EXISTS ota_release_lookup ON dynasty.ota_releases(channel,platform,runtime_version,seq DESC);
ALTER TABLE dynasty.ota_identity ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.ota_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.ota_releases ENABLE ROW LEVEL SECURITY;
-- CI's postgres/service identity is the only writer; no client role policies are created.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN
  REVOKE ALL ON dynasty.ota_identity,dynasty.ota_candidates,dynasty.ota_releases FROM anon;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
  REVOKE ALL ON dynasty.ota_identity,dynasty.ota_candidates,dynasty.ota_releases FROM authenticated;
 END IF;
END $$;

-- Even if another existing bucket has permissive policies, clients cannot write OTA assets.
DO $$ BEGIN
 IF to_regclass('storage.objects') IS NOT NULL AND EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') AND EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN
  EXECUTE 'CREATE POLICY dynasty_ota_no_client_insert ON storage.objects AS RESTRICTIVE FOR INSERT TO anon, authenticated WITH CHECK (bucket_id <> ''dynasty-ota-assets'')';
  EXECUTE 'CREATE POLICY dynasty_ota_no_client_update ON storage.objects AS RESTRICTIVE FOR UPDATE TO anon, authenticated USING (bucket_id <> ''dynasty-ota-assets'') WITH CHECK (bucket_id <> ''dynasty-ota-assets'')';
  EXECUTE 'CREATE POLICY dynasty_ota_no_client_delete ON storage.objects AS RESTRICTIVE FOR DELETE TO anon, authenticated USING (bucket_id <> ''dynasty-ota-assets'')';
 END IF;
END $$;
