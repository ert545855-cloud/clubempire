-- Alliances: up to 12 companies that share a weekly goal built from their members' weekly challenges.
CREATE TABLE IF NOT EXISTS dynasty.alliances(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text NOT NULL CHECK(char_length(name) BETWEEN 3 AND 32),
 tag text NOT NULL CHECK(tag ~ '^[A-Z0-9]{2,4}$'),
 description text NOT NULL DEFAULT '' CHECK(char_length(description)<=200),
 open boolean NOT NULL DEFAULT true,
 invite_code text NOT NULL UNIQUE,
 member_limit int NOT NULL DEFAULT 12 CHECK(member_limit BETWEEN 2 AND 30),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS alliances_name_ci ON dynasty.alliances(lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS alliances_tag ON dynasty.alliances(tag);
CREATE TABLE IF NOT EXISTS dynasty.alliance_members(
 company_id uuid PRIMARY KEY REFERENCES dynasty.companies(id) ON DELETE CASCADE,
 alliance_id uuid NOT NULL REFERENCES dynasty.alliances(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'member' CHECK(role IN ('leader','officer','member')),
 joined_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alliance_members_alliance ON dynasty.alliance_members(alliance_id);
CREATE UNIQUE INDEX IF NOT EXISTS alliance_one_leader ON dynasty.alliance_members(alliance_id) WHERE role='leader';
CREATE TABLE IF NOT EXISTS dynasty.alliance_log(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 alliance_id uuid NOT NULL REFERENCES dynasty.alliances(id) ON DELETE CASCADE,
 body text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS alliance_log_recent ON dynasty.alliance_log(alliance_id,created_at DESC);
