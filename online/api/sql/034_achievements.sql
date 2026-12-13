-- Achievements (unlocked once per company, gold paid on unlock) and the daily login streak.
CREATE TABLE IF NOT EXISTS dynasty.achievements(
 company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 code text NOT NULL,
 gold int NOT NULL CHECK(gold>=0),
 unlocked_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,code)
);
CREATE TABLE IF NOT EXISTS dynasty.achievement_checks(
 company_id uuid PRIMARY KEY REFERENCES dynasty.companies(id),
 checked_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS dynasty.daily_logins(
 company_id uuid PRIMARY KEY REFERENCES dynasty.companies(id),
 streak int NOT NULL CHECK(streak>=1),
 best_streak int NOT NULL CHECK(best_streak>=1),
 last_day date NOT NULL
);

ALTER TABLE dynasty.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.achievement_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.daily_logins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.achievements,dynasty.achievement_checks,dynasty.daily_logins FROM PUBLIC;
