-- Reviews up to 2,000 characters, so people can bring full reviews over from other apps.
DO $$
DECLARE c text;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.ratings'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ILIKE '%char_length(review)%'
  LOOP
    EXECUTE format('ALTER TABLE public.ratings DROP CONSTRAINT %I', c);
  END LOOP;
END $$;
ALTER TABLE public.ratings ADD CONSTRAINT ratings_review_length CHECK (char_length(review) <= 2000);
