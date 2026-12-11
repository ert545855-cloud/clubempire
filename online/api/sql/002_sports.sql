CREATE TABLE dynasty.clubs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 sport text NOT NULL CHECK(sport IN ('football','basketball','esports','boxing')),
 name text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,sport), FOREIGN KEY(company_id,sport) REFERENCES dynasty.company_branches(company_id,sport)
);
CREATE UNIQUE INDEX club_sport_name ON dynasty.clubs(sport,lower(name));
CREATE TABLE dynasty.athletes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 name text NOT NULL, age int NOT NULL CHECK(age BETWEEN 16 AND 50), position text NOT NULL,
 rating int NOT NULL CHECK(rating BETWEEN 1 AND 100), potential int NOT NULL CHECK(potential BETWEEN rating AND 100),
 attributes jsonb NOT NULL, morale int NOT NULL DEFAULT 80 CHECK(morale BETWEEN 0 AND 100),
 form int NOT NULL DEFAULT 70 CHECK(form BETWEEN 0 AND 100), condition int NOT NULL DEFAULT 100 CHECK(condition BETWEEN 0 AND 100),
 value bigint NOT NULL CHECK(value>0), last_trained_at timestamptz
);
CREATE INDEX athletes_club ON dynasty.athletes(club_id);
CREATE TABLE dynasty.athlete_contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id),
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id), wage_per_min bigint NOT NULL CHECK(wage_per_min>0),
 started_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz
);
CREATE UNIQUE INDEX athlete_active_contract ON dynasty.athlete_contracts(athlete_id) WHERE ended_at IS NULL;
CREATE TABLE dynasty.company_facilities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 kind text NOT NULL CHECK(kind IN ('arena','training','medical','academy')),
 level int NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 10),
 UNIQUE(club_id,kind)
);
CREATE TABLE dynasty.facility_upgrades (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), facility_id uuid NOT NULL REFERENCES dynasty.company_facilities(id),
 target_level int NOT NULL CHECK(target_level BETWEEN 2 AND 10),
 cost bigint NOT NULL CHECK(cost>0), completes_at timestamptz NOT NULL, completed_at timestamptz
);
CREATE UNIQUE INDEX one_pending_upgrade ON dynasty.facility_upgrades(facility_id) WHERE completed_at IS NULL;
CREATE TABLE dynasty.employees (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 role text NOT NULL CHECK(role IN ('coach','scout','doctor','analyst')),
 name text NOT NULL, skill int NOT NULL CHECK(skill BETWEEN 1 AND 100), wage_per_min bigint NOT NULL CHECK(wage_per_min>0),
 hired_at timestamptz NOT NULL DEFAULT now(), UNIQUE(club_id,role)
);
CREATE TABLE dynasty.training_sessions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id),
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id), cost bigint NOT NULL CHECK(cost>0),
 gain int NOT NULL CHECK(gain BETWEEN 0 AND 3), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE dynasty.transfer_listings (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id),
 seller_club_id uuid NOT NULL REFERENCES dynasty.clubs(id), price bigint NOT NULL CHECK(price>0),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','sold','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz
);
CREATE UNIQUE INDEX listing_one_open ON dynasty.transfer_listings(athlete_id) WHERE status='open';
CREATE INDEX listing_open ON dynasty.transfer_listings(created_at DESC) WHERE status='open';
CREATE TABLE dynasty.transfers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL UNIQUE REFERENCES dynasty.transfer_listings(id),
 athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id), seller_club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 buyer_club_id uuid NOT NULL REFERENCES dynasty.clubs(id), price bigint NOT NULL CHECK(price>0),
 fee bigint NOT NULL CHECK(fee>=0), created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(seller_club_id<>buyer_club_id)
);
CREATE TABLE dynasty.practice_matches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 own_score int NOT NULL CHECK(own_score>=0), opponent_score int NOT NULL CHECK(opponent_score>=0),
 opponent_name text NOT NULL, events jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX practice_club_time ON dynasty.practice_matches(club_id,created_at DESC);
