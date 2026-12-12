ALTER TABLE dynasty.company_facilities DROP CONSTRAINT IF EXISTS company_facilities_kind_check;
ALTER TABLE dynasty.company_facilities ADD CONSTRAINT company_facilities_kind_check CHECK(kind IN ('arena','training','medical','academy','residence'));
ALTER TABLE dynasty.sports_news DROP CONSTRAINT IF EXISTS sports_news_kind_check;
ALTER TABLE dynasty.sports_news ADD CONSTRAINT sports_news_kind_check CHECK(kind IN ('match','transfer','cup','facility','sponsor','club'));
INSERT INTO dynasty.company_facilities(club_id,kind) SELECT id,'residence' FROM dynasty.clubs WHERE ai_strength IS NULL ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION dynasty.facility_news() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
DECLARE label text;
BEGIN
 IF NEW.level<=OLD.level THEN RETURN NEW; END IF;
 label:=CASE NEW.kind WHEN 'arena' THEN 'Ana arena' WHEN 'academy' THEN 'Akademi' WHEN 'training' THEN 'Antrenman merkezi' WHEN 'medical' THEN 'Sağlık merkezi' ELSE 'Sporcu konaklama' END;
 INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body)
 SELECT 'facility:'||NEW.id||':'||NEW.level,'facility',cl.sport,cl.name||' tesisini geliştirdi',label||' · Seviye '||OLD.level||' → '||NEW.level FROM dynasty.clubs cl WHERE cl.id=NEW.club_id AND cl.ai_strength IS NULL ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER facility_news_completed AFTER UPDATE OF level ON dynasty.company_facilities FOR EACH ROW EXECUTE FUNCTION dynasty.facility_news();
CREATE OR REPLACE FUNCTION dynasty.sponsor_news() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
BEGIN
 INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body)
 SELECT 'sponsor:'||NEW.id,'sponsor',cl.sport,cl.name||' yeni sponsorluk imzaladı','7 günlük sponsorluk · '||to_char(NEW.payout::numeric/100,'FM999999999990.00')||' oyun ₺' FROM dynasty.clubs cl WHERE cl.id=NEW.club_id AND cl.ai_strength IS NULL ON CONFLICT DO NOTHING;
 RETURN NEW;
END $$;
CREATE TRIGGER sponsor_news_created AFTER INSERT ON dynasty.sponsor_contracts FOR EACH ROW EXECUTE FUNCTION dynasty.sponsor_news();
CREATE OR REPLACE FUNCTION dynasty.club_news() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
BEGIN
 IF NEW.ai_strength IS NULL THEN INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body) VALUES('club:'||NEW.id,'club',NEW.sport,NEW.name||' spor dünyasına katıldı','Yeni kulüp resmî olarak kuruldu.') ON CONFLICT DO NOTHING; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER club_news_created AFTER INSERT ON dynasty.clubs FOR EACH ROW EXECUTE FUNCTION dynasty.club_news();
CREATE OR REPLACE FUNCTION dynasty.match_news() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
BEGIN
 IF NEW.status='finished' AND OLD.status<>'finished' THEN
 INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body)
 SELECT 'match:'||NEW.id,'match',h.sport,h.name||' '||NEW.home_score||' : '||NEW.away_score||' '||a.name,
 (CASE WHEN NEW.home_score>NEW.away_score THEN h.name||' galip geldi.' WHEN NEW.away_score>NEW.home_score THEN a.name||' galip geldi.' ELSE 'Karşılaşma beraberlikle sonuçlandı.' END)||' · '||jsonb_array_length(NEW.events)||' kayıtlı maç olayı.'
 FROM dynasty.clubs h,dynasty.clubs a WHERE h.id=NEW.home_id AND a.id=NEW.away_id ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION dynasty.facility_news(),dynasty.sponsor_news(),dynasty.club_news() FROM PUBLIC;
DO $$ BEGIN IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='anon') THEN EXECUTE 'REVOKE ALL ON FUNCTION dynasty.facility_news(),dynasty.sponsor_news(),dynasty.club_news() FROM anon'; END IF; IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN EXECUTE 'REVOKE ALL ON FUNCTION dynasty.facility_news(),dynasty.sponsor_news(),dynasty.club_news() FROM authenticated'; END IF; END $$;
