-- Squad depth: existing clubs get young reserves once, and player condition recovers over time.
ALTER TABLE dynasty.clubs ADD COLUMN IF NOT EXISTS squad_depth_done boolean NOT NULL DEFAULT false;
-- Clubs founded from now on already start with reserves; AI clubs manage their own squads.
UPDATE dynasty.clubs SET squad_depth_done=true WHERE ai_strength IS NOT NULL;
CREATE TABLE IF NOT EXISTS dynasty.condition_recovery(
 id int PRIMARY KEY CHECK(id=1),
 recovered_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO dynasty.condition_recovery(id) VALUES(1) ON CONFLICT DO NOTHING;
