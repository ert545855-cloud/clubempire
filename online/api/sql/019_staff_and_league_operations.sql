CREATE TABLE dynasty.ops_admins(user_id uuid PRIMARY KEY REFERENCES dynasty.users(id),created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE dynasty.staff_wallets(user_id uuid PRIMARY KEY REFERENCES dynasty.users(id),balance bigint NOT NULL DEFAULT 0 CHECK(balance>=0));
CREATE TABLE dynasty.staff_contracts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),club_id uuid NOT NULL REFERENCES dynasty.clubs(id),user_id uuid NOT NULL REFERENCES dynasty.users(id),
 offered_by uuid NOT NULL REFERENCES dynasty.users(id), days int NOT NULL CHECK(days IN(7,14,30)),daily_salary bigint NOT NULL CHECK(daily_salary BETWEEN 100 AND 1000000),
 target_wins int NOT NULL CHECK(target_wins BETWEEN 1 AND 30),bonus bigint NOT NULL CHECK(bonus BETWEEN 0 AND 5000000),
 status text NOT NULL DEFAULT 'offered' CHECK(status IN('offered','active','declined','cancelled','completed')),
 created_at timestamptz NOT NULL DEFAULT now(),starts_at timestamptz,ends_at timestamptz,ended_at timestamptz,
 paid_days int NOT NULL DEFAULT 0 CHECK(paid_days>=0 AND paid_days<=days),bonus_paid bigint NOT NULL DEFAULT 0 CHECK(bonus_paid>=0 AND bonus_paid<=bonus),
 refunded bigint NOT NULL DEFAULT 0 CHECK(refunded>=0)
);
CREATE UNIQUE INDEX staff_contract_open ON dynasty.staff_contracts(club_id) WHERE status IN('offered','active');
CREATE INDEX staff_contract_due ON dynasty.staff_contracts(status,ends_at);
CREATE TABLE dynasty.staff_wallet_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,user_id uuid NOT NULL REFERENCES dynasty.users(id),contract_id uuid REFERENCES dynasty.staff_contracts(id),event_key text NOT NULL UNIQUE,kind text NOT NULL,amount bigint NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE dynasty.league_sanctions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),inspection_id uuid NOT NULL UNIQUE REFERENCES dynasty.league_inspections(id),season_id uuid NOT NULL,division int NOT NULL,club_id uuid NOT NULL,
 proposed_by uuid NOT NULL REFERENCES dynasty.users(id),points int NOT NULL CHECK(points BETWEEN 0 AND 6),fine bigint NOT NULL CHECK(fine BETWEEN 0 AND 5000000),
 reason text NOT NULL CHECK(length(reason) BETWEEN 5 AND 500),status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,resolved_by uuid REFERENCES dynasty.users(id),resolution text,
 FOREIGN KEY(season_id,club_id) REFERENCES dynasty.competition_entries(season_id,club_id),CHECK(points>0 OR fine>0)
);
CREATE INDEX league_sanction_club ON dynasty.league_sanctions(season_id,club_id,status);
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['ops_admins','staff_wallets','staff_contracts','staff_wallet_events','league_sanctions'] LOOP
 EXECUTE format('ALTER TABLE dynasty.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON dynasty.%I FROM PUBLIC',t);
 END LOOP; END $$;
