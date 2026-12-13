-- Club identity: a crest and home/away kits designed by the president (null = generated from the name).
ALTER TABLE dynasty.clubs ADD COLUMN IF NOT EXISTS crest jsonb;
ALTER TABLE dynasty.clubs ADD COLUMN IF NOT EXISTS kit jsonb;
