-- Board expectations per season, board trust, and members' confidence votes.
ALTER TABLE dynasty.clubs ADD COLUMN IF NOT EXISTS board_confidence int NOT NULL DEFAULT 60 CHECK(board_confidence BETWEEN 0 AND 100);
ALTER TABLE dynasty.clubs ADD COLUMN IF NOT EXISTS board_failures int NOT NULL DEFAULT 0 CHECK(board_failures BETWEEN 0 AND 10);
CREATE TABLE IF NOT EXISTS dynasty.board_goals(
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id),
 board_target text NOT NULL CHECK(board_target IN ('avoid_relegation','top_half','promotion','title')),
 target text NOT NULL CHECK(target IN ('avoid_relegation','top_half','promotion','title')),
 status text NOT NULL DEFAULT 'proposed' CHECK(status IN ('proposed','agreed','met','missed')),
 expected_rank int NOT NULL,peers int NOT NULL,final_rank int,
 grant_paid bigint NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now(),decided_at timestamptz,
 PRIMARY KEY(club_id,season_id)
);
CREATE TABLE IF NOT EXISTS dynasty.board_votes(
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id),
 yes int NOT NULL CHECK(yes BETWEEN 0 AND 100),passed boolean NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(club_id,season_id)
);

ALTER TABLE dynasty.board_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.board_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.board_goals,dynasty.board_votes FROM PUBLIC;
