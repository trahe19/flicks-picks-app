-- Add optional name field to invitations for email personalization.
ALTER TABLE invitations
  ADD COLUMN IF NOT EXISTS invited_name TEXT;
