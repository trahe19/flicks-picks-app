-- Premium plan flag (set by admins until checkout exists). Premium raises guild_limit too.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_premium BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS premium_since TIMESTAMPTZ;
select 'premium ok' as status;
