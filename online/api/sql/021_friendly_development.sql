ALTER TABLE dynasty.athletes ADD COLUMN development_xp numeric(6,2) NOT NULL DEFAULT 0 CHECK(development_xp BETWEEN 0 AND 99.99);
ALTER TABLE dynasty.friendly_matches ADD COLUMN development jsonb;
