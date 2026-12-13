CREATE TABLE dynasty.tactic_reports (
 company_id uuid NOT NULL REFERENCES dynasty.companies(id), match_id uuid NOT NULL REFERENCES dynasty.matches(id), opponent_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 tactic text NOT NULL, formation text, purchased_at timestamptz NOT NULL DEFAULT clock_timestamp(), cost int NOT NULL CHECK(cost=50), PRIMARY KEY(company_id,match_id)
);
REVOKE ALL ON dynasty.tactic_reports FROM PUBLIC;
ALTER TABLE dynasty.tactic_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE dynasty.sports_news DROP CONSTRAINT IF EXISTS sports_news_kind_check;
ALTER TABLE dynasty.sports_news ADD CONSTRAINT sports_news_kind_check CHECK(kind IN ('match','transfer','cup','facility','sponsor','club','injury'));
CREATE OR REPLACE FUNCTION dynasty.injury_news() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
BEGIN
 IF NEW.injured_until IS NOT NULL AND NEW.injured_until>clock_timestamp() AND (OLD.injured_until IS NULL OR OLD.injured_until<=clock_timestamp()) THEN
 INSERT INTO dynasty.sports_news(event_key,kind,sport,title,body)
 SELECT 'injury:'||NEW.id||':'||extract(epoch FROM NEW.injured_until),'injury',cl.sport,NEW.name||' sakatlandı',cl.name||' · Tahmini dönüş: '||to_char(NEW.injured_until AT TIME ZONE 'UTC','DD.MM.YYYY HH24:MI')||' UTC. Sağlık merkezi iyileşme süresini değiştirebilir.' FROM dynasty.clubs cl WHERE cl.id=NEW.club_id ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER injury_news_created AFTER UPDATE OF injured_until ON dynasty.athletes FOR EACH ROW EXECUTE FUNCTION dynasty.injury_news();
REVOKE ALL ON FUNCTION dynasty.injury_news() FROM PUBLIC;
