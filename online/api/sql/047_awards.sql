-- Season-end ceremony: per-season player stats, awards per league division and who has watched the ceremony.
CREATE TABLE IF NOT EXISTS dynasty.athlete_season_stats(
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id) ON DELETE CASCADE,
 athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id) ON DELETE CASCADE,
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 apps int NOT NULL DEFAULT 0, goals int NOT NULL DEFAULT 0, assists int NOT NULL DEFAULT 0, saves int NOT NULL DEFAULT 0,
 motm int NOT NULL DEFAULT 0, rating_sum numeric(8,1) NOT NULL DEFAULT 0,
 PRIMARY KEY(season_id,athlete_id,club_id)
);
CREATE INDEX IF NOT EXISTS athlete_season_stats_club ON dynasty.athlete_season_stats(season_id,club_id);
CREATE TABLE IF NOT EXISTS dynasty.season_ceremonies(
 season_id uuid PRIMARY KEY REFERENCES dynasty.seasons(id) ON DELETE CASCADE,
 presented_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dynasty.season_awards(
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id) ON DELETE CASCADE,
 division int NOT NULL,
 award text NOT NULL CHECK(award IN ('champion','top_scorer','top_assists','golden_glove','player','young','best_xi')),
 slot int NOT NULL DEFAULT 0,
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id) ON DELETE CASCADE,
 athlete_id uuid REFERENCES dynasty.athletes(id) ON DELETE SET NULL,
 name text NOT NULL, club_name text NOT NULL, position text,
 stat jsonb NOT NULL DEFAULT '{}'::jsonb,
 reward bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(season_id,division,award,slot)
);
CREATE INDEX IF NOT EXISTS season_awards_club ON dynasty.season_awards(club_id);
CREATE TABLE IF NOT EXISTS dynasty.ceremony_views(
 company_id uuid NOT NULL REFERENCES dynasty.companies(id) ON DELETE CASCADE,
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id) ON DELETE CASCADE,
 seen_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,season_id)
);
