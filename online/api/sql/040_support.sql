-- Player support: tickets with a message thread, staff-only notes, priority, assignment and satisfaction rating.
CREATE TABLE IF NOT EXISTS dynasty.support_tickets(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES dynasty.users(id),
 category text NOT NULL CHECK(category IN ('account','payment','bug','transfer','match','report','suggestion','other')),
 subject text NOT NULL CHECK(length(subject) BETWEEN 3 AND 120),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','waiting_player','resolved','closed')),
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high','urgent')),
 assignee_id uuid REFERENCES dynasty.users(id),
 context jsonb NOT NULL DEFAULT '{}',
 player_unread boolean NOT NULL DEFAULT false,
 staff_unread boolean NOT NULL DEFAULT true,
 rating smallint CHECK(rating BETWEEN 1 AND 5),
 first_response_at timestamptz,
 resolved_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_tickets_user ON dynasty.support_tickets(user_id,updated_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_queue ON dynasty.support_tickets(status,priority,updated_at);
CREATE TABLE IF NOT EXISTS dynasty.support_messages(
 id bigserial PRIMARY KEY,
 ticket_id uuid NOT NULL REFERENCES dynasty.support_tickets(id) ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES dynasty.users(id),
 staff boolean NOT NULL,
 internal boolean NOT NULL DEFAULT false CHECK(NOT internal OR staff),
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_ticket ON dynasty.support_messages(ticket_id,id);
ALTER TABLE dynasty.support_tickets ENABLE ROW LEVEL SECURITY;ALTER TABLE dynasty.support_messages ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON dynasty.support_tickets FROM PUBLIC;REVOKE ALL ON dynasty.support_messages FROM PUBLIC;
