ALTER TABLE dynasty.clubs ADD COLUMN ticket int NOT NULL DEFAULT 40 CHECK(ticket BETWEEN 10 AND 200),
 ADD COLUMN suite_price int NOT NULL DEFAULT 250 CHECK(suite_price BETWEEN 100 AND 1500),
 ADD COLUMN support int NOT NULL DEFAULT 65 CHECK(support BETWEEN 0 AND 100),
 ADD COLUMN fan_day boolean NOT NULL DEFAULT false;
ALTER TABLE dynasty.matches ADD COLUMN gate jsonb;
CREATE INDEX club_matchday_report ON dynasty.matches(home_id,finished_at DESC) WHERE status='finished' AND gate IS NOT NULL;
ALTER TABLE dynasty.transfers ADD COLUMN agent_fee bigint NOT NULL DEFAULT 0,
 ADD COLUMN signing_bonus bigint NOT NULL DEFAULT 0, ADD COLUMN term int NOT NULL DEFAULT 90;
CREATE TABLE dynasty.shortlist(company_id uuid NOT NULL REFERENCES dynasty.companies(id),
 listing_id uuid NOT NULL REFERENCES dynasty.transfer_listings(id) ON DELETE CASCADE,
 PRIMARY KEY(company_id,listing_id));
ALTER TABLE dynasty.shortlist ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.shortlist FROM PUBLIC;
