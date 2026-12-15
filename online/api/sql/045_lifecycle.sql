-- Player lifecycle: ageing each 30-day season, development curve, announced retirements,
-- per-club career stats and club legends.
ALTER TABLE dynasty.athletes
 ADD COLUMN IF NOT EXISTS retiring boolean NOT NULL DEFAULT false,
 ADD COLUMN IF NOT EXISTS peak_rating int,
 ADD COLUMN IF NOT EXISTS retired_from uuid REFERENCES dynasty.clubs(id) ON DELETE SET NULL;
UPDATE dynasty.athletes SET peak_rating=rating WHERE peak_rating IS NULL;
CREATE TABLE dynasty.athlete_club_stats(
 athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id) ON DELETE CASCADE,
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 apps int NOT NULL DEFAULT 0,goals int NOT NULL DEFAULT 0,assists int NOT NULL DEFAULT 0,saves int NOT NULL DEFAULT 0,motm int NOT NULL DEFAULT 0,
 rating_sum numeric(9,1) NOT NULL DEFAULT 0,
 first_at timestamptz NOT NULL DEFAULT now(),last_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(athlete_id,club_id)
);
CREATE INDEX athlete_club_stats_club ON dynasty.athlete_club_stats(club_id);
CREATE TABLE dynasty.athlete_stat_settlements(match_key text PRIMARY KEY,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE dynasty.club_legends(
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id) ON DELETE CASCADE,
 name text NOT NULL,position text NOT NULL,
 apps int NOT NULL,goals int NOT NULL,assists int NOT NULL,saves int NOT NULL,motm int NOT NULL,
 avg_rating numeric(3,1),peak_rating int,title text NOT NULL,
 retired_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(club_id,athlete_id)
);
-- One row per processed season boundary. The current one is marked done so deploying does not age everyone at once.
CREATE TABLE dynasty.lifecycle_ticks(epoch int PRIMARY KEY,processed_at timestamptz NOT NULL DEFAULT now(),aged int NOT NULL DEFAULT 0,retired int NOT NULL DEFAULT 0,announced int NOT NULL DEFAULT 0,regens int NOT NULL DEFAULT 0);
INSERT INTO dynasty.lifecycle_ticks(epoch) VALUES(floor(extract(epoch FROM now())/(30*86400))::int) ON CONFLICT DO NOTHING;
ALTER TABLE dynasty.athlete_club_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.athlete_stat_settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.club_legends ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.lifecycle_ticks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.athlete_club_stats,dynasty.athlete_stat_settlements,dynasty.club_legends,dynasty.lifecycle_ticks FROM PUBLIC;
