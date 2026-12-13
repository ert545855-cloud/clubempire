-- Transfer talks: bid for any player at another club, negotiate the fee with the club (AI clubs answer at once),
-- then personal terms with the player and his agent. AI clubs also bid for human clubs' players.
CREATE TABLE IF NOT EXISTS dynasty.transfer_talks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id),
 buyer_club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 seller_club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 stage text NOT NULL DEFAULT 'club' CHECK(stage IN ('club','player')),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','completed','rejected','withdrawn','expired','collapsed')),
 turn text NOT NULL CHECK(turn IN ('buyer','seller','player')),
 round int NOT NULL DEFAULT 1 CHECK(round BETWEEN 1 AND 4),
 fee bigint NOT NULL CHECK(fee>0),
 ask bigint CHECK(ask>0),
 wage bigint,days int,agent_fee bigint,wage_ask bigint,agent_ask bigint,
 incoming boolean NOT NULL DEFAULT false,
 history jsonb NOT NULL DEFAULT '[]',
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '24 hours',
 CHECK(buyer_club_id<>seller_club_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS transfer_talks_open ON dynasty.transfer_talks(athlete_id,buyer_club_id) WHERE status='open';
CREATE INDEX IF NOT EXISTS transfer_talks_seller ON dynasty.transfer_talks(seller_club_id,status);
CREATE INDEX IF NOT EXISTS transfer_talks_buyer ON dynasty.transfer_talks(buyer_club_id,status);
CREATE TABLE IF NOT EXISTS dynasty.transfer_cooldowns(
 buyer_club_id uuid NOT NULL REFERENCES dynasty.clubs(id),
 athlete_id uuid NOT NULL REFERENCES dynasty.athletes(id),
 until timestamptz NOT NULL,
 PRIMARY KEY(buyer_club_id,athlete_id)
);
-- Transfers agreed in talks have no listing.
ALTER TABLE dynasty.transfers ALTER COLUMN listing_id DROP NOT NULL;
ALTER TABLE dynasty.transfers ADD COLUMN IF NOT EXISTS talk_id uuid UNIQUE REFERENCES dynasty.transfer_talks(id);
ALTER TABLE dynasty.transfers DROP CONSTRAINT IF EXISTS transfers_source;
ALTER TABLE dynasty.transfers ADD CONSTRAINT transfers_source CHECK(listing_id IS NOT NULL OR talk_id IS NOT NULL);
