CREATE TABLE dynasty.community_rooms (
 code text PRIMARY KEY, name text NOT NULL, description text NOT NULL, sort_order int NOT NULL UNIQUE
);
INSERT INTO dynasty.community_rooms(code,name,description,sort_order) VALUES
 ('general','Genel sohbet','Tüm spor yöneticilerinin buluşma noktası',1),
 ('football','Futbol','Kulüpler, maçlar ve taktikler',2),
 ('basketball','Basketbol','Parke ve takım yönetimi',3),
 ('esports','E-spor','Dijital arenalar',4),
 ('boxing','Boks','Ring ve organizasyonlar',5),
 ('market','Transfer merkezi','Transfer ilanları ve sporcu pazarı',6);
CREATE TABLE dynasty.community_entries (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 author_id uuid NOT NULL REFERENCES dynasty.users(id),
 kind text NOT NULL CHECK(kind IN ('post','reply','chat')),
 room_code text REFERENCES dynasty.community_rooms(code),
 parent_id bigint REFERENCES dynasty.community_entries(id),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(), deleted_at timestamptz, hidden_at timestamptz,
 CHECK((kind='post' AND room_code IS NULL AND parent_id IS NULL) OR
       (kind='reply' AND room_code IS NULL AND parent_id IS NOT NULL) OR
       (kind='chat' AND room_code IS NOT NULL AND parent_id IS NULL))
);
CREATE INDEX community_feed ON dynasty.community_entries(id DESC) WHERE kind='post' AND deleted_at IS NULL AND hidden_at IS NULL;
CREATE INDEX community_room ON dynasty.community_entries(room_code,id DESC) WHERE kind='chat';
CREATE INDEX community_reply ON dynasty.community_entries(parent_id,id DESC) WHERE kind='reply';
CREATE INDEX community_author ON dynasty.community_entries(author_id,created_at DESC);
CREATE TABLE dynasty.community_follows (
 follower_id uuid NOT NULL REFERENCES dynasty.users(id), followed_id uuid NOT NULL REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(follower_id,followed_id), CHECK(follower_id<>followed_id)
);
CREATE INDEX community_followed ON dynasty.community_follows(followed_id);
CREATE TABLE dynasty.community_likes (
 entry_id bigint NOT NULL REFERENCES dynasty.community_entries(id), user_id uuid NOT NULL REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(entry_id,user_id)
);
CREATE TABLE dynasty.community_reposts (
 entry_id bigint NOT NULL REFERENCES dynasty.community_entries(id), user_id uuid NOT NULL REFERENCES dynasty.users(id),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(entry_id,user_id)
);
CREATE INDEX community_reposts_user ON dynasty.community_reposts(user_id,created_at DESC);
CREATE TABLE dynasty.community_reports (
 entry_id bigint NOT NULL REFERENCES dynasty.community_entries(id), reporter_id uuid NOT NULL REFERENCES dynasty.users(id),
 reason text NOT NULL CHECK(reason IN ('spam','abuse','threat','other')), created_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','resolved','dismissed')),
 PRIMARY KEY(entry_id,reporter_id)
);
CREATE INDEX community_pending_reports ON dynasty.community_reports(created_at) WHERE status='pending';
CREATE TABLE dynasty.community_moderation_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, moderator_id uuid NOT NULL REFERENCES dynasty.users(id),
 entry_id bigint NOT NULL REFERENCES dynasty.community_entries(id), action text NOT NULL CHECK(action IN ('hide','dismiss')),
 created_at timestamptz NOT NULL DEFAULT now()
);
