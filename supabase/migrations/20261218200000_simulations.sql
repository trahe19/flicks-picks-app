-- Admin season simulator: sandbox guilds that don't count toward anyone's guild limit.
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS is_simulation BOOLEAN NOT NULL DEFAULT FALSE;

CREATE OR REPLACE FUNCTION enforce_guild_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  member_limit  INTEGER;
BEGIN
  -- Simulation guilds are admin sandboxes: never limited, never counted.
  IF EXISTS (SELECT 1 FROM guilds WHERE id = NEW.guild_id AND is_simulation) THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO current_count
  FROM guild_critics gc
  JOIN guilds g ON g.id = gc.guild_id
  WHERE gc.critic_id = NEW.critic_id AND NOT g.is_simulation;

  SELECT guild_limit INTO member_limit
  FROM profiles WHERE id = NEW.critic_id;

  IF current_count >= COALESCE(member_limit, 2) THEN
    RAISE EXCEPTION 'Guild limit reached. Upgrade to join more guilds.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- A simulation guild runs on its own calendar: the date its owner has advanced it to.
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS sim_date DATE;
