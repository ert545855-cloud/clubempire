-- Season pass v2 (20 levels, free and premium tracks) and the event centre.
CREATE TABLE IF NOT EXISTS dynasty.pass_xp(
 company_id uuid NOT NULL REFERENCES dynasty.companies(id) ON DELETE CASCADE,
 key text NOT NULL,
 period text NOT NULL,
 xp int NOT NULL CHECK(xp>0 AND xp<=500),
 source text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,key)
);
CREATE INDEX IF NOT EXISTS pass_xp_period ON dynasty.pass_xp(company_id,period);
CREATE TABLE IF NOT EXISTS dynasty.pass_claims(
 company_id uuid NOT NULL REFERENCES dynasty.companies(id) ON DELETE CASCADE,
 period text NOT NULL,
 level int NOT NULL CHECK(level BETWEEN 1 AND 20),
 track text NOT NULL CHECK(track IN ('free','premium')),
 claimed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(company_id,period,level,track)
);
CREATE TABLE IF NOT EXISTS dynasty.game_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 metric text NOT NULL,
 title text NOT NULL CHECK(char_length(title) BETWEEN 3 AND 60),
 description text NOT NULL CHECK(char_length(description)<=300),
 starts_at timestamptz NOT NULL,
 ends_at timestamptz NOT NULL,
 tiers jsonb NOT NULL,
 auto boolean NOT NULL DEFAULT false,
 created_by uuid REFERENCES dynasty.users(id) ON DELETE SET NULL,
 cancelled_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(ends_at>starts_at AND ends_at<=starts_at+interval '14 days')
);
CREATE INDEX IF NOT EXISTS game_events_window ON dynasty.game_events(ends_at,starts_at);
CREATE UNIQUE INDEX IF NOT EXISTS game_events_auto_start ON dynasty.game_events(starts_at) WHERE auto;
CREATE TABLE IF NOT EXISTS dynasty.event_claims(
 event_id uuid NOT NULL REFERENCES dynasty.game_events(id) ON DELETE CASCADE,
 company_id uuid NOT NULL REFERENCES dynasty.companies(id) ON DELETE CASCADE,
 tier int NOT NULL,
 claimed_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id,company_id,tier)
);
