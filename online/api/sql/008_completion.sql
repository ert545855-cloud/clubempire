ALTER TABLE dynasty.athletes ALTER COLUMN club_id DROP NOT NULL;
ALTER TABLE dynasty.athletes ADD COLUMN free_agent_sport text CHECK(free_agent_sport IN ('football','basketball','esports','boxing'));
ALTER TABLE dynasty.athletes ADD CONSTRAINT athlete_owner_state CHECK((club_id IS NULL AND free_agent_sport IS NOT NULL) OR (club_id IS NOT NULL AND free_agent_sport IS NULL));
CREATE INDEX free_agent_market ON dynasty.athletes(free_agent_sport,rating DESC) WHERE club_id IS NULL;
ALTER TABLE dynasty.reward_claims ADD COLUMN claimed_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE dynasty.season_pass_claims(company_id uuid NOT NULL REFERENCES dynasty.companies(id),period text NOT NULL,tier int NOT NULL CHECK(tier BETWEEN 1 AND 5),created_at timestamptz DEFAULT now(),PRIMARY KEY(company_id,period,tier));
CREATE TABLE dynasty.news_comment_reports(comment_id bigint NOT NULL REFERENCES dynasty.news_comments(id),reporter_id uuid NOT NULL REFERENCES dynasty.users(id),reason text NOT NULL,created_at timestamptz DEFAULT now(),resolved_at timestamptz,PRIMARY KEY(comment_id,reporter_id));
