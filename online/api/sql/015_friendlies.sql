CREATE TABLE dynasty.friendly_matches(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 home_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 away_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','declined','cancelled','scheduled','live','finished')),
 delay_minutes int NOT NULL CHECK(delay_minutes IN(5,15,60)),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 scheduled_at timestamptz,started_at timestamptz,finished_at timestamptz,
 home_score int,away_score int,events jsonb NOT NULL DEFAULT '[]'::jsonb,
 CHECK(home_id<>away_id),CHECK(home_score IS NULL OR home_score>=0),CHECK(away_score IS NULL OR away_score>=0)
);
CREATE INDEX friendly_due ON dynasty.friendly_matches(status,scheduled_at);
CREATE INDEX friendly_home ON dynasty.friendly_matches(home_id,created_at DESC);
CREATE INDEX friendly_away ON dynasty.friendly_matches(away_id,created_at DESC);
ALTER TABLE dynasty.friendly_matches ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.friendly_matches FROM PUBLIC;
