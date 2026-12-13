-- Live matches: keep what is needed to re-run a match after a touchline decision,
-- and give matches with a human manager a longer live window (3 real seconds per match minute).
ALTER TABLE dynasty.matches ADD COLUMN IF NOT EXISTS sim jsonb;
ALTER TABLE dynasty.matches ADD COLUMN IF NOT EXISTS live_seconds int NOT NULL DEFAULT 90 CHECK(live_seconds BETWEEN 30 AND 900);
ALTER TABLE dynasty.friendly_matches ADD COLUMN IF NOT EXISTS sim jsonb;
ALTER TABLE dynasty.friendly_matches ADD COLUMN IF NOT EXISTS live_seconds int NOT NULL DEFAULT 90 CHECK(live_seconds BETWEEN 30 AND 900);
-- Events of a live match up to the current match clock. Events without a clock (older engines)
-- are spread evenly over the live window.
CREATE OR REPLACE FUNCTION dynasty.revealed_events(ev jsonb,started timestamptz,live int) RETURNS jsonb
LANGUAGE sql VOLATILE SET search_path=pg_catalog,dynasty AS $$
 SELECT coalesce(jsonb_agg(e.value ORDER BY e.ordinality),'[]'::jsonb)
 FROM jsonb_array_elements(coalesce(ev,'[]'::jsonb)) WITH ORDINALITY e(value,ordinality)
 WHERE coalesce((e.value->>'elapsedSeconds')::float8,(e.ordinality-1)::float8/greatest(1,jsonb_array_length(ev)-1)*5400)
  <= greatest(0,extract(epoch FROM clock_timestamp()-started))/greatest(1,live)*5400
$$;
