-- The commissioner's pick of emblem for the guild (a key from GUILD_EMBLEMS). Null = one chosen from the guild's id.
ALTER TABLE public.guilds ADD COLUMN IF NOT EXISTS emblem TEXT;
