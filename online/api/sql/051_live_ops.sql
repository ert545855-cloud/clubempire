-- Announcements shown in the game (and optionally sent to every inbox) from the operations panel.
CREATE TABLE IF NOT EXISTS dynasty.announcements(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL CHECK(char_length(title) BETWEEN 3 AND 80),
 body text NOT NULL CHECK(char_length(body) BETWEEN 3 AND 1000),
 kind text NOT NULL DEFAULT 'info' CHECK(kind IN ('info','event','update','maintenance')),
 pinned boolean NOT NULL DEFAULT false,
 notified boolean NOT NULL DEFAULT false,
 starts_at timestamptz NOT NULL DEFAULT now(),
 ends_at timestamptz NOT NULL,
 created_by uuid REFERENCES dynasty.users(id) ON DELETE SET NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 cancelled_at timestamptz,
 CHECK(ends_at>starts_at AND ends_at<=starts_at+interval '60 days')
);
CREATE INDEX IF NOT EXISTS announcements_live ON dynasty.announcements(ends_at) WHERE cancelled_at IS NULL;
CREATE TABLE IF NOT EXISTS dynasty.announcement_reads(
 announcement_id uuid NOT NULL REFERENCES dynasty.announcements(id) ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES dynasty.users(id) ON DELETE CASCADE,
 read_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(announcement_id,user_id)
);
