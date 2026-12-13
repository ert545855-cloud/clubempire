-- Deploy core migrations 001–008 first and keep dynasty schema private.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
CREATE TABLE IF NOT EXISTS dynasty.worker_state (id integer PRIMARY KEY CHECK(id=1), lease_until timestamptz NOT NULL DEFAULT '-infinity', last_started_at timestamptz, last_completed_at timestamptz, last_error text);
INSERT INTO dynasty.worker_state(id) VALUES(1) ON CONFLICT DO NOTHING;
REVOKE ALL ON dynasty.worker_state FROM PUBLIC, anon, authenticated;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name='sports_dynasty_worker') THEN PERFORM vault.create_secret(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),'sports_dynasty_worker','Private game scheduler authentication'); END IF; END $$;
ALTER FUNCTION dynasty.match_news() SET search_path=pg_catalog,dynasty;
ALTER FUNCTION dynasty.match_room() SET search_path=pg_catalog,dynasty;
ALTER FUNCTION dynasty.reject_ledger_change() SET search_path=pg_catalog,dynasty;
ALTER FUNCTION dynasty.transfer_news() SET search_path=pg_catalog,dynasty;
-- Schedule after deploying function with verify_jwt=false (custom app authentication).
SELECT cron.schedule('sports-dynasty-world-clock','* * * * *',$job$ SELECT net.http_post(url:='https://qeprqyhtxumrmemnwmct.supabase.co/functions/v1/dynasty-api/worker',headers:=jsonb_build_object('Content-Type','application/json','x-dynasty-worker',(SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name='sports_dynasty_worker')),body:='{}'::jsonb,timeout_milliseconds:=55000) $job$);
