-- Keep the owner's return slot reserved. All regular roster mutations already lock company finances.
CREATE OR REPLACE FUNCTION dynasty.loan_capacity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
DECLARE occupied int;
BEGIN
 IF NEW.club_id IS NULL OR (TG_OP='UPDATE' AND NEW.club_id IS NOT DISTINCT FROM OLD.club_id) THEN RETURN NEW; END IF;
 SELECT (SELECT count(*) FROM dynasty.athletes WHERE club_id=NEW.club_id)+(SELECT count(*) FROM dynasty.player_loans WHERE lender_id=NEW.club_id AND status='active') INTO occupied;
 IF occupied>=40 THEN RAISE EXCEPTION 'Roster capacity including loan reservations exceeded' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER loan_roster_capacity BEFORE INSERT OR UPDATE OF club_id ON dynasty.athletes FOR EACH ROW EXECUTE FUNCTION dynasty.loan_capacity();
REVOKE ALL ON FUNCTION dynasty.loan_capacity() FROM PUBLIC;
