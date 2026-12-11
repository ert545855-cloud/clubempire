ALTER TABLE dynasty.clubs ADD COLUMN division int NOT NULL DEFAULT 5 CHECK(division BETWEEN 1 AND 5);
ALTER TABLE dynasty.competition_entries ADD COLUMN division int NOT NULL DEFAULT 5 CHECK(division BETWEEN 1 AND 5);
ALTER TABLE dynasty.athlete_contracts ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (now()+interval '90 days');
ALTER TABLE dynasty.companies ADD COLUMN verified boolean NOT NULL DEFAULT false;
ALTER TABLE dynasty.community_entries ADD COLUMN post_type text NOT NULL DEFAULT 'ordinary' CHECK(post_type IN ('ordinary','press','journalism'));
CREATE TABLE dynasty.lineups(club_id uuid PRIMARY KEY REFERENCES dynasty.clubs(id),formation text NOT NULL,players jsonb NOT NULL,updated_at timestamptz DEFAULT now());
CREATE TABLE dynasty.reward_claims(company_id uuid REFERENCES dynasty.companies(id),code text,period text,gold int NOT NULL CHECK(gold>=0),PRIMARY KEY(company_id,code,period));
CREATE TABLE dynasty.entitlements(company_id uuid REFERENCES dynasty.companies(id),sku text,expires_at timestamptz,PRIMARY KEY(company_id,sku));
CREATE TABLE dynasty.shop_orders(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL REFERENCES dynasty.companies(id),sku text NOT NULL,gold int NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE dynasty.admin_audit(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,admin_id uuid NOT NULL REFERENCES dynasty.users(id),action text NOT NULL,target text NOT NULL,reason text NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE dynasty.sports_news(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,event_key text UNIQUE NOT NULL,kind text NOT NULL CHECK(kind IN ('match','transfer','cup')),sport text NOT NULL,title text NOT NULL,body text NOT NULL,created_at timestamptz DEFAULT now());
CREATE TABLE dynasty.news_comments(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,news_id bigint NOT NULL REFERENCES dynasty.sports_news(id),author_id uuid NOT NULL REFERENCES dynasty.users(id),body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),created_at timestamptz DEFAULT now(),hidden boolean NOT NULL DEFAULT false);
CREATE INDEX news_comment_idx ON dynasty.news_comments(news_id,id DESC);
CREATE TABLE dynasty.community_groups(code text PRIMARY KEY REFERENCES dynasty.community_rooms(code),owner_id uuid NOT NULL REFERENCES dynasty.users(id),created_at timestamptz DEFAULT now());
CREATE TABLE dynasty.group_members(code text REFERENCES dynasty.community_groups(code),user_id uuid REFERENCES dynasty.users(id),PRIMARY KEY(code,user_id));
CREATE TABLE dynasty.media_companies(company_id uuid PRIMARY KEY REFERENCES dynasty.companies(id),name text NOT NULL UNIQUE,created_at timestamptz DEFAULT now());
CREATE TABLE dynasty.polls(entry_id bigint PRIMARY KEY REFERENCES dynasty.community_entries(id),options jsonb NOT NULL,closes_at timestamptz NOT NULL);
CREATE TABLE dynasty.poll_votes(entry_id bigint REFERENCES dynasty.polls(entry_id),user_id uuid REFERENCES dynasty.users(id),choice int NOT NULL CHECK(choice BETWEEN 0 AND 3),PRIMARY KEY(entry_id,user_id));
CREATE TABLE dynasty.cups(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),sport text NOT NULL,week_start date NOT NULL,status text NOT NULL DEFAULT 'registration' CHECK(status IN ('registration','running','finished')),champion_id uuid REFERENCES dynasty.clubs(id),UNIQUE(sport,week_start));
CREATE TABLE dynasty.cup_entries(cup_id uuid REFERENCES dynasty.cups(id),club_id uuid REFERENCES dynasty.clubs(id),joined_at timestamptz DEFAULT now(),PRIMARY KEY(cup_id,club_id));
CREATE TABLE dynasty.cup_games(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),cup_id uuid NOT NULL REFERENCES dynasty.cups(id),round int NOT NULL CHECK(round IN (1,2)),slot int NOT NULL CHECK(slot IN (1,2)),home_id uuid NOT NULL REFERENCES dynasty.clubs(id),away_id uuid NOT NULL REFERENCES dynasty.clubs(id),scheduled_at timestamptz NOT NULL,winner_id uuid REFERENCES dynasty.clubs(id),home_score int,away_score int,events jsonb NOT NULL DEFAULT '[]',finished_at timestamptz,UNIQUE(cup_id,round,slot),CHECK(home_id<>away_id));
CREATE INDEX cup_due ON dynasty.cup_games(scheduled_at) WHERE finished_at IS NULL;
CREATE OR REPLACE FUNCTION dynasty.transfer_news() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) SELECT 'transfer:'||NEW.id,'transfer',b.sport,a.name||' yeni kulübünde',s.name||' → '||b.name||' · '||to_char(NEW.price::numeric/100,'FM999999999999990.00')||' oyun ₺' FROM dynasty.athletes a,dynasty.clubs s,dynasty.clubs b WHERE a.id=NEW.athlete_id AND s.id=NEW.seller_club_id AND b.id=NEW.buyer_club_id ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER publish_transfer AFTER INSERT ON dynasty.transfers FOR EACH ROW EXECUTE FUNCTION dynasty.transfer_news();
CREATE OR REPLACE FUNCTION dynasty.match_news() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='finished' AND OLD.status<>'finished' THEN
 INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) SELECT 'match:'||NEW.id,'match',h.sport,h.name||' '||NEW.home_score||' : '||NEW.away_score||' '||a.name,'Resmî lig sonucu' FROM dynasty.clubs h,dynasty.clubs a WHERE h.id=NEW.home_id AND a.id=NEW.away_id ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER publish_match AFTER UPDATE ON dynasty.matches FOR EACH ROW EXECUTE FUNCTION dynasty.match_news();

CREATE OR REPLACE FUNCTION dynasty.match_room() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='live' AND OLD.status<>'live' THEN
 PERFORM pg_advisory_xact_lock(78124003);
 INSERT INTO dynasty.community_rooms(code,name,description,sort_order)
 SELECT 'match-'||NEW.id,left(h.name||' / '||a.name,100),'Canlı lig maçı tartışması',(SELECT coalesce(max(sort_order),0)+1 FROM dynasty.community_rooms) FROM dynasty.clubs h,dynasty.clubs a WHERE h.id=NEW.home_id AND a.id=NEW.away_id ON CONFLICT(code) DO NOTHING;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER live_match_room AFTER UPDATE ON dynasty.matches FOR EACH ROW EXECUTE FUNCTION dynasty.match_room();
