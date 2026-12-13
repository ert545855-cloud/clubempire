CREATE TABLE dynasty.branch_manager_roles (
 club_id uuid PRIMARY KEY REFERENCES dynasty.clubs(id), user_id uuid NOT NULL REFERENCES dynasty.users(id),
 appointed_by uuid NOT NULL REFERENCES dynasty.users(id), appointed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX branch_manager_user ON dynasty.branch_manager_roles(user_id);
CREATE TABLE dynasty.branch_manager_invites (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id), recipient_id uuid NOT NULL REFERENCES dynasty.users(id),
 invited_by uuid NOT NULL REFERENCES dynasty.users(id), status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined','revoked')),
 created_at timestamptz NOT NULL DEFAULT now(), responded_at timestamptz
);
CREATE UNIQUE INDEX branch_one_pending ON dynasty.branch_manager_invites(club_id) WHERE status='pending';
CREATE TABLE dynasty.branch_transfer_requests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),club_id uuid NOT NULL REFERENCES dynasty.clubs(id),requested_by uuid NOT NULL REFERENCES dynasty.users(id),
 listing_id uuid NOT NULL REFERENCES dynasty.transfer_listings(id), quoted_price bigint NOT NULL CHECK(quoted_price>0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected','expired')),created_at timestamptz NOT NULL DEFAULT now(),resolved_at timestamptz,
 transfer_id uuid REFERENCES dynasty.transfers(id)
);
CREATE UNIQUE INDEX branch_one_transfer_request ON dynasty.branch_transfer_requests(club_id,listing_id) WHERE status='pending';
CREATE TABLE dynasty.league_candidates (
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id), division int NOT NULL CHECK(division BETWEEN 1 AND 5),
 user_id uuid NOT NULL REFERENCES dynasty.users(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(season_id,division,user_id)
);
CREATE TABLE dynasty.league_votes (
 season_id uuid NOT NULL,division int NOT NULL,club_id uuid NOT NULL REFERENCES dynasty.clubs(id),candidate_id uuid NOT NULL,
 PRIMARY KEY(season_id,division,club_id),FOREIGN KEY(season_id,division,candidate_id) REFERENCES dynasty.league_candidates(season_id,division,user_id)
);
CREATE TABLE dynasty.league_presidents (
 season_id uuid NOT NULL,division int NOT NULL,user_id uuid NOT NULL,elected_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(season_id,division),FOREIGN KEY(season_id,division,user_id) REFERENCES dynasty.league_candidates(season_id,division,user_id)
);
CREATE TABLE dynasty.league_inspections (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),season_id uuid NOT NULL,division int NOT NULL,club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 inspector_id uuid NOT NULL REFERENCES dynasty.users(id), outcome text NOT NULL CHECK(outcome IN ('clear','warning','review')),
 note text NOT NULL CHECK(length(note) BETWEEN 5 AND 500),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(season_id,division) REFERENCES dynasty.league_presidents(season_id,division),FOREIGN KEY(season_id,club_id) REFERENCES dynasty.competition_entries(season_id,club_id)
);
CREATE TABLE dynasty.governance_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id uuid NOT NULL REFERENCES dynasty.users(id), action text NOT NULL, target text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
DO $$ DECLARE t text; BEGIN FOREACH t IN ARRAY ARRAY['branch_manager_roles','branch_manager_invites','branch_transfer_requests','league_candidates','league_votes','league_presidents','league_inspections','governance_audit'] LOOP
 EXECUTE format('ALTER TABLE dynasty.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON dynasty.%I FROM PUBLIC',t);
 END LOOP; END $$;
