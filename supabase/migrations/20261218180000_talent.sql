-- Talent: draft actors and directors. They score a share of their movies' points
-- in each month they have a qualifying release (actors: top-2 billed; directors).
CREATE TABLE IF NOT EXISTS people (
  id           UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  tmdb_id      INTEGER     NOT NULL UNIQUE,
  name         TEXT        NOT NULL,
  profile_url  TEXT,
  popularity   NUMERIC     NOT NULL DEFAULT 0,
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE people ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "people_select" ON people;
CREATE POLICY "people_select" ON people FOR SELECT USING (TRUE);

CREATE TABLE IF NOT EXISTS movie_credits (
  movie_id   UUID    NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  person_id  UUID    NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  role       TEXT    NOT NULL CHECK (role IN ('actor', 'director')),
  billing    INTEGER NOT NULL DEFAULT 0,  -- cast order (0 = top billed); 0 for directors
  PRIMARY KEY (movie_id, person_id, role)
);
CREATE INDEX IF NOT EXISTS idx_movie_credits_person ON movie_credits(person_id);
ALTER TABLE movie_credits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "movie_credits_select" ON movie_credits;
CREATE POLICY "movie_credits_select" ON movie_credits FOR SELECT USING (TRUE);

ALTER TABLE movies ADD COLUMN IF NOT EXISTS credits_checked_at TIMESTAMPTZ;

-- Guild talent settings
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS talent_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS actor_slots INTEGER NOT NULL DEFAULT 1 CHECK (actor_slots BETWEEN 0 AND 2);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS director_slots INTEGER NOT NULL DEFAULT 1 CHECK (director_slots BETWEEN 0 AND 2);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS actor_picks INTEGER NOT NULL DEFAULT 3 CHECK (actor_picks BETWEEN 0 AND 5);
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS director_picks INTEGER NOT NULL DEFAULT 3 CHECK (director_picks BETWEEN 0 AND 5);

-- Draft picks can be a movie or a person (as actor or director)
ALTER TABLE draft_picks ALTER COLUMN movie_id DROP NOT NULL;
ALTER TABLE draft_picks ADD COLUMN IF NOT EXISTS person_id UUID REFERENCES people(id);
ALTER TABLE draft_picks ADD COLUMN IF NOT EXISTS talent_role TEXT CHECK (talent_role IN ('actor', 'director'));
ALTER TABLE draft_picks DROP CONSTRAINT IF EXISTS draft_picks_one_target;
ALTER TABLE draft_picks ADD CONSTRAINT draft_picks_one_target
  CHECK ((movie_id IS NOT NULL AND person_id IS NULL) OR (movie_id IS NULL AND person_id IS NOT NULL AND talent_role IS NOT NULL));
CREATE UNIQUE INDEX IF NOT EXISTS uq_draft_picks_person ON draft_picks(draft_id, person_id) WHERE person_id IS NOT NULL;

-- Talent on rosters
CREATE TABLE IF NOT EXISTS roster_people (
  roster_id     UUID        NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  person_id     UUID        NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  role          TEXT        NOT NULL CHECK (role IN ('actor', 'director')),
  acquired_via  TEXT        NOT NULL DEFAULT 'draft',
  added_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (roster_id, person_id)
);
ALTER TABLE roster_people ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "roster_people_select" ON roster_people;
CREATE POLICY "roster_people_select" ON roster_people
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM rosters r WHERE r.id = roster_people.roster_id AND is_guild_member(r.guild_id)));

-- Who fills each month's talent slots (explicit picks; frozen automatically when the month's first qualifying movie opens)
CREATE TABLE IF NOT EXISTS talent_starts (
  roster_id  UUID    NOT NULL REFERENCES rosters(id) ON DELETE CASCADE,
  month      INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  role       TEXT    NOT NULL CHECK (role IN ('actor', 'director')),
  person_id  UUID    NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  PRIMARY KEY (roster_id, month, role, person_id)
);
ALTER TABLE talent_starts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "talent_starts_select" ON talent_starts;
CREATE POLICY "talent_starts_select" ON talent_starts
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM rosters r WHERE r.id = talent_starts.roster_id AND is_guild_member(r.guild_id)));
-- All talent writes go through server code (service role).
