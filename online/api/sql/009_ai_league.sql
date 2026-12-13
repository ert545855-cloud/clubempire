ALTER TABLE dynasty.clubs ADD COLUMN IF NOT EXISTS ai_strength int CHECK(ai_strength BETWEEN 40 AND 90);
CREATE INDEX IF NOT EXISTS clubs_ai ON dynasty.clubs(sport) WHERE ai_strength IS NOT NULL;
CREATE TABLE IF NOT EXISTS dynasty.ai_league_seed (season_id uuid PRIMARY KEY REFERENCES dynasty.seasons(id), created_at timestamptz DEFAULT now());
REVOKE ALL ON dynasty.ai_league_seed FROM PUBLIC;
