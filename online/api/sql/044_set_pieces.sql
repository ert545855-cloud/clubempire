-- Set-piece takers chosen by the manager (athlete ids); empty means the engine picks the best.
ALTER TABLE dynasty.lineups ADD COLUMN IF NOT EXISTS set_pieces jsonb NOT NULL DEFAULT '{}'::jsonb;
