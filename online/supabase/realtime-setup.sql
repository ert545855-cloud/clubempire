CREATE OR REPLACE FUNCTION dynasty.realtime_event() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,dynasty AS $$
BEGIN
 IF TG_TABLE_NAME='notifications' THEN PERFORM pg_notify('dynasty_realtime',json_build_object('type','notifications','user',NEW.user_id)::text);
 ELSIF TG_TABLE_NAME='messages' THEN
 PERFORM pg_notify('dynasty_realtime',json_build_object('type','dm','user',NEW.recipient_id)::text);
 PERFORM pg_notify('dynasty_realtime',json_build_object('type','dm','user',NEW.sender_id)::text);
 ELSE PERFORM pg_notify('dynasty_realtime','{"type":"community"}'); END IF;
 RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION dynasty.realtime_event() FROM PUBLIC,anon,authenticated;
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.notifications;
CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE ON dynasty.notifications FOR EACH ROW EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.messages;
CREATE TRIGGER dynasty_ws_notify AFTER INSERT ON dynasty.messages FOR EACH ROW EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.community_entries; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.community_entries FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.community_likes; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.community_likes FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.community_reposts; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.community_reposts FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.community_follows; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.community_follows FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.sports_news; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.sports_news FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.poll_votes; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.poll_votes FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
DROP TRIGGER IF EXISTS dynasty_ws_notify ON dynasty.news_comments; CREATE TRIGGER dynasty_ws_notify AFTER INSERT OR UPDATE OR DELETE ON dynasty.news_comments FOR EACH STATEMENT EXECUTE FUNCTION dynasty.realtime_event();
