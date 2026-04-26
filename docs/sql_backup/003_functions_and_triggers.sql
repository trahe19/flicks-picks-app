-- ============================================================
-- Migration 003: Functions & Triggers
-- ============================================================

-- ── Auto-create profile on user sign-up ──────────────────────────────────────

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(NEW.email, '@', 1)
    ),
    NEW.raw_user_meta_data->>'avatar_url'
  )
  ON CONFLICT (id) DO UPDATE
    SET
      display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
      avatar_url   = COALESCE(EXCLUDED.avatar_url,   profiles.avatar_url),
      updated_at   = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── Auto-update updated_at ────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER profiles_updated_at
  BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER guilds_updated_at
  BEFORE UPDATE ON guilds   FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TRIGGER movies_updated_at
  BEFORE UPDATE ON movies   FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── Enforce guild member limit (free tier = 2) ────────────────────────────────

CREATE OR REPLACE FUNCTION enforce_guild_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count INTEGER;
  member_limit  INTEGER;
BEGIN
  SELECT COUNT(*) INTO current_count
  FROM guild_critics WHERE critic_id = NEW.critic_id;

  SELECT guild_limit INTO member_limit
  FROM profiles WHERE id = NEW.critic_id;

  IF current_count >= COALESCE(member_limit, 2) THEN
    RAISE EXCEPTION 'Guild limit reached. Upgrade to join more guilds.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER check_guild_limit
  BEFORE INSERT ON guild_critics
  FOR EACH ROW EXECUTE FUNCTION enforce_guild_limit();

-- ── Auto-create roster on guild_critics insert ────────────────────────────────

CREATE OR REPLACE FUNCTION create_roster_for_new_critic()
RETURNS TRIGGER AS $$
DECLARE
  guild_season INTEGER;
BEGIN
  SELECT season_year INTO guild_season FROM guilds WHERE id = NEW.guild_id;
  INSERT INTO rosters (guild_id, critic_id, season_year)
  VALUES (NEW.guild_id, NEW.critic_id, guild_season)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_guild_critic_created
  AFTER INSERT ON guild_critics
  FOR EACH ROW EXECUTE FUNCTION create_roster_for_new_critic();

-- ── Expire stale invitations ──────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION expire_stale_invitations()
RETURNS VOID AS $$
  UPDATE invitations
  SET status = 'expired'
  WHERE status = 'pending' AND expires_at < NOW();
$$ LANGUAGE SQL SECURITY DEFINER;

-- Run via Supabase cron (pg_cron) or a daily Edge Function:
-- SELECT cron.schedule('expire-invitations', '0 0 * * *', 'SELECT expire_stale_invitations()');
