-- Player personality (1-20 each, centred on 10) drives development, morale swings, big-match nerves and contract talks.
-- Existing athletes get a random personality once; new rows get one from the column default.
ALTER TABLE dynasty.athletes
 ADD COLUMN IF NOT EXISTS professionalism smallint NOT NULL DEFAULT (1+floor(random()*10)+floor(random()*11))::smallint,
 ADD COLUMN IF NOT EXISTS ambition smallint NOT NULL DEFAULT (1+floor(random()*10)+floor(random()*11))::smallint,
 ADD COLUMN IF NOT EXISTS temperament smallint NOT NULL DEFAULT (1+floor(random()*10)+floor(random()*11))::smallint,
 ADD COLUMN IF NOT EXISTS loyalty smallint NOT NULL DEFAULT (1+floor(random()*10)+floor(random()*11))::smallint,
 ADD COLUMN IF NOT EXISTS pressure smallint NOT NULL DEFAULT (1+floor(random()*10)+floor(random()*11))::smallint;
DO $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='athletes_personality_range') THEN
  ALTER TABLE dynasty.athletes ADD CONSTRAINT athletes_personality_range CHECK(
   professionalism BETWEEN 1 AND 20 AND ambition BETWEEN 1 AND 20 AND temperament BETWEEN 1 AND 20 AND loyalty BETWEEN 1 AND 20 AND pressure BETWEEN 1 AND 20);
 END IF;
END$$;
