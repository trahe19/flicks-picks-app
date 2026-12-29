-- Audience answers, product events and "less like this" for the Lobby.
-- All three are SERVER-ONLY: RLS on with no policies, so only the service role
-- (our server code) can read or write them. Demographics live outside `profiles`
-- on purpose, because profiles are readable by other users.

-- 1. Optional "about you" answers from the welcome flow. Every field can be skipped.
CREATE TABLE IF NOT EXISTS profile_private (
  user_id       UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  age_range     TEXT CHECK (age_range IN ('13-17', '18-24', '25-34', '35-44', '45-54', '55+', 'na')),
  gender        TEXT CHECK (gender IN ('woman', 'man', 'nonbinary', 'self', 'na')),
  fav_genres    TEXT[] NOT NULL DEFAULT '{}',
  theater_freq  TEXT CHECK (theater_freq IN ('weekly', 'monthly', 'few_year', 'rarely')),
  streaming     TEXT[] NOT NULL DEFAULT '{}',
  how_heard     TEXT CHECK (how_heard IN ('friend', 'tiktok', 'instagram', 'letterboxd', 'reddit', 'search', 'other')),
  answered_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE profile_private ENABLE ROW LEVEL SECURITY;

-- 2. Product events: page views and key actions, for feature usage and experiments.
CREATE TABLE IF NOT EXISTS events (
  id          BIGSERIAL PRIMARY KEY,
  user_id     UUID REFERENCES profiles(id) ON DELETE CASCADE,
  name        TEXT NOT NULL CHECK (char_length(name) <= 64),
  path        TEXT CHECK (char_length(path) <= 200),
  variant     TEXT CHECK (char_length(variant) <= 64),
  props       JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_events_name_time ON events (name, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_user_time ON events (user_id, created_at DESC);
ALTER TABLE events ENABLE ROW LEVEL SECURITY;

-- 3. "Less like this" in the Lobby: hide an author or a kind of post for one viewer.
CREATE TABLE IF NOT EXISTS feed_hides (
  user_id     UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  kind        TEXT NOT NULL CHECK (kind IN ('author', 'game')),
  target      TEXT NOT NULL CHECK (char_length(target) <= 64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, target)
);
ALTER TABLE feed_hides ENABLE ROW LEVEL SECURITY;
