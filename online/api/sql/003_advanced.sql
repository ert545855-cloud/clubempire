ALTER TABLE dynasty.clubs ADD COLUMN tactic text NOT NULL DEFAULT 'balanced' CHECK(tactic IN ('balanced','attack','defense'));
ALTER TABLE dynasty.athletes ADD COLUMN injured_until timestamptz;
CREATE TABLE dynasty.sponsor_contracts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 sponsor_code text NOT NULL, payout bigint NOT NULL CHECK(payout>0), starts_at timestamptz NOT NULL DEFAULT now(),
 ends_at timestamptz NOT NULL, UNIQUE(club_id,sponsor_code,starts_at)
);
CREATE INDEX sponsor_club ON dynasty.sponsor_contracts(club_id,ends_at);
CREATE TABLE dynasty.scout_assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 completes_at timestamptz NOT NULL, candidate jsonb NOT NULL, cost bigint NOT NULL CHECK(cost>0),
 resolved_at timestamptz, outcome text CHECK(outcome IN ('signed','dismissed'))
);
CREATE UNIQUE INDEX scout_one_active ON dynasty.scout_assignments(club_id) WHERE resolved_at IS NULL;
CREATE TABLE dynasty.seasons (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), sport text NOT NULL CHECK(sport IN ('football','basketball','esports','boxing')),
 starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL,
 UNIQUE(sport,starts_at), CHECK(ends_at>starts_at)
);
CREATE TABLE dynasty.competition_entries (
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 joined_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(season_id,club_id)
);
CREATE TABLE dynasty.matches (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), season_id uuid NOT NULL REFERENCES dynasty.seasons(id),
 home_id uuid NOT NULL REFERENCES dynasty.clubs(id), away_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 scheduled_at timestamptz NOT NULL, started_at timestamptz, finished_at timestamptz,
 home_score int CHECK(home_score>=0), away_score int CHECK(away_score>=0),
 status text NOT NULL DEFAULT 'scheduled' CHECK(status IN ('scheduled','live','finished')),
 events jsonb NOT NULL DEFAULT '[]'::jsonb,
 CHECK(home_id<>away_id), UNIQUE(season_id,home_id,away_id)
);
CREATE INDEX match_due ON dynasty.matches(scheduled_at) WHERE status IN ('scheduled','live');
CREATE INDEX match_home ON dynasty.matches(home_id,scheduled_at);
CREATE INDEX match_away ON dynasty.matches(away_id,scheduled_at);
CREATE TABLE dynasty.notifications (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, user_id uuid NOT NULL REFERENCES dynasty.users(id),
 kind text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), read_at timestamptz
);
CREATE INDEX notification_user ON dynasty.notifications(user_id,id DESC);
CREATE TABLE dynasty.friendships (
 requester_id uuid NOT NULL REFERENCES dynasty.users(id), recipient_id uuid NOT NULL REFERENCES dynasty.users(id),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(requester_id,recipient_id), CHECK(requester_id<>recipient_id)
);
CREATE UNIQUE INDEX friendship_pair ON dynasty.friendships(least(requester_id,recipient_id),greatest(requester_id,recipient_id));
CREATE TABLE dynasty.blocks (
 blocker_id uuid NOT NULL REFERENCES dynasty.users(id), blocked_id uuid NOT NULL REFERENCES dynasty.users(id),
 PRIMARY KEY(blocker_id,blocked_id), CHECK(blocker_id<>blocked_id)
);
CREATE TABLE dynasty.messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, sender_id uuid NOT NULL REFERENCES dynasty.users(id),
 recipient_id uuid NOT NULL REFERENCES dynasty.users(id), body text NOT NULL CHECK(length(body) BETWEEN 1 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(), CHECK(sender_id<>recipient_id)
);
CREATE INDEX message_sender ON dynasty.messages(sender_id,recipient_id,id DESC);
CREATE INDEX message_recipient ON dynasty.messages(recipient_id,sender_id,id DESC);
CREATE TABLE dynasty.message_reports (
 reporter_id uuid NOT NULL REFERENCES dynasty.users(id), message_id bigint NOT NULL REFERENCES dynasty.messages(id),
 reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(reporter_id,message_id)
);
CREATE TABLE dynasty.transfer_offers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), listing_id uuid NOT NULL REFERENCES dynasty.transfer_listings(id),
 buyer_club_id uuid NOT NULL REFERENCES dynasty.clubs(id), price bigint NOT NULL CHECK(price>0),
 turn text NOT NULL CHECK(turn IN ('seller','buyer')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','rejected','expired')),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_pending_offer ON dynasty.transfer_offers(listing_id,buyer_club_id) WHERE status='pending';
CREATE TABLE dynasty.season_rewards (
 season_id uuid NOT NULL REFERENCES dynasty.seasons(id), club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 rank int NOT NULL CHECK(rank>0), amount bigint NOT NULL CHECK(amount>=0), PRIMARY KEY(season_id,club_id)
);
