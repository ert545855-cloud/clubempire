CREATE TABLE dynasty.friend_leagues(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 name text NOT NULL CHECK(length(name) BETWEEN 3 AND 40),capacity int NOT NULL CHECK(capacity BETWEEN 4 AND 20),
 invite_code text NOT NULL UNIQUE CHECK(invite_code ~ '^[A-F0-9]{12}$'),
 status text NOT NULL DEFAULT 'open' CHECK(status IN('open','running','finished')),created_at timestamptz NOT NULL DEFAULT now(),started_at timestamptz,finished_at timestamptz
);
CREATE TABLE dynasty.friend_league_teams(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),league_id uuid NOT NULL REFERENCES dynasty.friend_leagues(id),club_id uuid REFERENCES dynasty.clubs(id),
 name text NOT NULL,ai_strength int CHECK(ai_strength BETWEEN 40 AND 75),
 CHECK((club_id IS NULL)=(ai_strength IS NOT NULL)),UNIQUE(league_id,club_id),UNIQUE(league_id,id)
);
CREATE INDEX friend_league_memberships ON dynasty.friend_league_teams(club_id,league_id);
CREATE TABLE dynasty.friend_league_games(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),league_id uuid NOT NULL REFERENCES dynasty.friend_leagues(id),round int NOT NULL CHECK(round BETWEEN 1 AND 20),
 home_id uuid NOT NULL,away_id uuid NOT NULL,scheduled_at timestamptz NOT NULL,finished_at timestamptz,
 home_score int CHECK(home_score>=0),away_score int CHECK(away_score>=0),
 CHECK(home_id<>away_id),CHECK((finished_at IS NULL AND home_score IS NULL AND away_score IS NULL) OR (finished_at IS NOT NULL AND home_score IS NOT NULL AND away_score IS NOT NULL)),
 FOREIGN KEY(league_id,home_id) REFERENCES dynasty.friend_league_teams(league_id,id),
 FOREIGN KEY(league_id,away_id) REFERENCES dynasty.friend_league_teams(league_id,id)
);
CREATE UNIQUE INDEX friend_league_pair ON dynasty.friend_league_games(league_id,least(home_id,away_id),greatest(home_id,away_id));
CREATE INDEX friend_league_due ON dynasty.friend_league_games(scheduled_at) WHERE finished_at IS NULL;
CREATE TABLE dynasty.friend_league_badges(league_id uuid PRIMARY KEY REFERENCES dynasty.friend_leagues(id),team_id uuid NOT NULL,club_id uuid REFERENCES dynasty.clubs(id),awarded_at timestamptz NOT NULL DEFAULT now(),FOREIGN KEY(league_id,team_id) REFERENCES dynasty.friend_league_teams(league_id,id));
ALTER TABLE dynasty.friend_leagues ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.friend_league_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.friend_league_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.friend_league_badges ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.transfer_talks ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.transfer_cooldowns ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.friend_leagues,dynasty.friend_league_teams,dynasty.friend_league_games,dynasty.friend_league_badges,dynasty.transfer_talks,dynasty.transfer_cooldowns FROM PUBLIC;
