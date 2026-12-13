CREATE TABLE dynasty.post_media(
 entry_id bigint PRIMARY KEY REFERENCES dynasty.community_entries(id),
 mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','video/mp4')),
 bytes bytea NOT NULL CHECK(octet_length(bytes) BETWEEN 1 AND 4194304),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_pending ON dynasty.post_media(entry_id) WHERE status='pending';
