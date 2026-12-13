-- 028 reserved by concurrent squad-depth feature. No existing data is rewritten.
ALTER TABLE dynasty.athletes DROP CONSTRAINT IF EXISTS athletes_age_check;
ALTER TABLE dynasty.athletes ADD CONSTRAINT athletes_age_check CHECK(age BETWEEN 15 AND 50);
CREATE TABLE dynasty.academy_intakes(
 club_id uuid NOT NULL REFERENCES dynasty.clubs(id),season_start timestamptz NOT NULL,
 facility_level int NOT NULL CHECK(facility_level BETWEEN 1 AND 10),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(club_id,season_start)
);
CREATE TABLE dynasty.academy_prospects(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),club_id uuid NOT NULL,season_start timestamptz NOT NULL,
 name text NOT NULL,age int NOT NULL CHECK(age BETWEEN 15 AND 17),position text NOT NULL,
 initial_rating int NOT NULL CHECK(initial_rating BETWEEN 1 AND 100),potential int NOT NULL CHECK(potential BETWEEN initial_rating AND 100),
 attributes jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'academy' CHECK(status IN('academy','promoted','listed','released')),
 athlete_id uuid REFERENCES dynasty.athletes(id) ON DELETE SET NULL, resolved_at timestamptz,
 FOREIGN KEY(club_id,season_start) REFERENCES dynasty.academy_intakes(club_id,season_start)
);
CREATE INDEX academy_prospects_club ON dynasty.academy_prospects(club_id,status,created_at);
ALTER TABLE dynasty.academy_intakes ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.academy_prospects ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.academy_intakes,dynasty.academy_prospects FROM PUBLIC;
