CREATE TABLE dynasty.ai_management_days (club_id uuid NOT NULL REFERENCES dynasty.clubs(id), day date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(club_id,day));
REVOKE ALL ON dynasty.ai_management_days FROM PUBLIC;
ALTER TABLE dynasty.ai_management_days ENABLE ROW LEVEL SECURITY;
