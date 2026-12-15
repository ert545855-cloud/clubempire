-- Continental cup: one edition per football league season for the best clubs of the previous season.
-- Two groups of four, then semi-finals and a final decided on penalties when level.
CREATE TABLE IF NOT EXISTS dynasty.continental_editions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 sport text NOT NULL,
 season_id uuid NOT NULL UNIQUE REFERENCES dynasty.seasons(id) ON DELETE CASCADE,
 number int NOT NULL,
 status text NOT NULL DEFAULT 'group' CHECK(status IN ('group','knockout','finished')),
 champion_id uuid REFERENCES dynasty.clubs(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz
);
CREATE TABLE IF NOT EXISTS dynasty.continental_entries(
 edition_id uuid NOT NULL REFERENCES dynasty.continental_editions(id) ON DELETE CASCADE,
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 grp text NOT NULL CHECK(grp IN ('A','B')),
 seed int NOT NULL CHECK(seed BETWEEN 1 AND 8),
 qualified_as text NOT NULL,
 PRIMARY KEY(edition_id,club_id),
 UNIQUE(edition_id,seed)
);
CREATE TABLE IF NOT EXISTS dynasty.continental_games(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 edition_id uuid NOT NULL REFERENCES dynasty.continental_editions(id) ON DELETE CASCADE,
 stage text NOT NULL CHECK(stage IN ('group','semi','final')),
 grp text CHECK(grp IN ('A','B')),
 matchday int NOT NULL,
 slot int NOT NULL,
 home_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 away_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 scheduled_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','finished')),
 started_at timestamptz,
 live_seconds int NOT NULL DEFAULT 0,
 home_score int, away_score int,
 events jsonb NOT NULL DEFAULT '[]'::jsonb,
 shootout jsonb,
 winner_id uuid REFERENCES dynasty.clubs(id) ON DELETE SET NULL,
 finished_at timestamptz,
 UNIQUE(edition_id,stage,matchday,slot)
);
CREATE INDEX IF NOT EXISTS continental_due ON dynasty.continental_games(scheduled_at) WHERE status='scheduled';
