-- New accounts start with the movie-themed default picture (no Google/Apple photo copied in).
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, display_name)
  VALUES (
    NEW.id,
    COALESCE(
      NEW.raw_user_meta_data->>'full_name',
      NEW.raw_user_meta_data->>'name',
      split_part(NEW.email, '@', 1)
    )
  )
  ON CONFLICT (id) DO UPDATE
    SET
      display_name = COALESCE(EXCLUDED.display_name, profiles.display_name),
      updated_at   = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Tyler's account carried Google's letter placeholder; drop it so the default shows.
UPDATE profiles SET avatar_url = NULL WHERE id = 'a131dc9e-9d3c-4ab9-9db3-248d3060714a' AND avatar_url LIKE '%googleusercontent%';
