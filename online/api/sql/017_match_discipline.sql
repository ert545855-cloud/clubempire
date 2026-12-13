ALTER TABLE dynasty.athletes ADD COLUMN IF NOT EXISTS yellow_cards integer NOT NULL DEFAULT 0 CHECK(yellow_cards BETWEEN 0 AND 2);
ALTER TABLE dynasty.athletes ADD COLUMN IF NOT EXISTS suspension_matches integer NOT NULL DEFAULT 0 CHECK(suspension_matches>=0);
CREATE TABLE IF NOT EXISTS dynasty.match_discipline_settlements(match_key text PRIMARY KEY, settled_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE dynasty.match_discipline_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.match_discipline_settlements FROM PUBLIC;
