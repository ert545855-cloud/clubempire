-- Rivalries: every pair of clubs that has met builds "heat" from their matches; 60+ is a derby.
-- Stored heat is the value right after the last meeting; it fades on read (see src/rivalries.ts).
CREATE TABLE dynasty.rivalries(
 club_a uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 club_b uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 sport text NOT NULL,
 heat numeric(5,1) NOT NULL DEFAULT 0 CHECK(heat BETWEEN 0 AND 100),
 meetings int NOT NULL DEFAULT 0,
 a_wins int NOT NULL DEFAULT 0,
 b_wins int NOT NULL DEFAULT 0,
 draws int NOT NULL DEFAULT 0,
 a_goals int NOT NULL DEFAULT 0,
 b_goals int NOT NULL DEFAULT 0,
 biggest jsonb,
 last_result jsonb,
 last_met_at timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(club_a,club_b),
 CHECK(club_a<club_b)
);
CREATE INDEX rivalries_b ON dynasty.rivalries(club_b);
CREATE TABLE dynasty.rivalry_settlements(match_key text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE dynasty.rivalries ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.rivalry_settlements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.rivalries,dynasty.rivalry_settlements FROM PUBLIC;
