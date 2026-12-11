CREATE SCHEMA IF NOT EXISTS dynasty;
CREATE TABLE IF NOT EXISTS dynasty.users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text NOT NULL UNIQUE,
 password_hash text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 suspended boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS dynasty.sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES dynasty.users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user ON dynasty.sessions(user_id);
CREATE TABLE IF NOT EXISTS dynasty.password_resets (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES dynasty.users(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS dynasty.user_profiles (
 user_id uuid PRIMARY KEY REFERENCES dynasty.users(id), username text NOT NULL,
 ceo_name text NOT NULL, avatar text NOT NULL, country char(2) NOT NULL, ceo_level int NOT NULL DEFAULT 1 CHECK(ceo_level>=1)
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username ON dynasty.user_profiles(lower(username));
CREATE TABLE IF NOT EXISTS dynasty.companies (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL UNIQUE REFERENCES dynasty.users(id),
 name text NOT NULL, logo text NOT NULL, level int NOT NULL DEFAULT 1 CHECK(level BETWEEN 1 AND 6),
 reputation int NOT NULL DEFAULT 0, fans bigint NOT NULL DEFAULT 0,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS companies_name ON dynasty.companies(lower(name));
CREATE TABLE IF NOT EXISTS dynasty.company_branches (
 company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 sport text NOT NULL CHECK(sport IN ('football','basketball','esports','boxing')),
 PRIMARY KEY(company_id,sport)
);
-- All cash figures are integer game cents. Rates are per minute; no floating point money.
CREATE TABLE IF NOT EXISTS dynasty.company_finances (
 company_id uuid PRIMARY KEY REFERENCES dynasty.companies(id),
 cash bigint NOT NULL, gold bigint NOT NULL DEFAULT 0 CHECK(gold>=0),
 debt bigint NOT NULL DEFAULT 0 CHECK(debt>=0),
 income_per_min bigint NOT NULL DEFAULT 500 CHECK(income_per_min>=0),
 expense_per_min bigint NOT NULL DEFAULT 200 CHECK(expense_per_min>=0),
 last_settled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS dynasty.financial_ledger (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 event_key text NOT NULL, kind text NOT NULL, amount bigint NOT NULL, balance_after bigint NOT NULL,
 period_start timestamptz, period_end timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(company_id,event_key)
);
CREATE INDEX IF NOT EXISTS ledger_company ON dynasty.financial_ledger(company_id,id DESC);
CREATE OR REPLACE FUNCTION dynasty.reject_ledger_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'ledger is append-only'; END $$;
DROP TRIGGER IF EXISTS ledger_immutable ON dynasty.financial_ledger;
CREATE TRIGGER ledger_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON dynasty.financial_ledger
 FOR EACH STATEMENT EXECUTE FUNCTION dynasty.reject_ledger_change();
