-- Co-founder badge (Tyler and Grant). Both are also Premium.
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS is_cofounder BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE profiles SET is_premium = TRUE, premium_since = COALESCE(premium_since, NOW()), guild_limit = GREATEST(guild_limit, 100), is_cofounder = TRUE
WHERE id IN ('a131dc9e-9d3c-4ab9-9db3-248d3060714a', '6f272549-b664-4869-a66c-ea0751a84c4a');
