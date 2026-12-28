-- Dynasty mode (a guild setting). Actors and directors carry into the next season; movies reset;
-- one bench spot per team may hold a "future" movie from a later season (it takes the spot and
-- scores only in its own season); each new season opens with a rookie draft (worst record first).
ALTER TABLE guilds ADD COLUMN IF NOT EXISTS dynasty BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE roster_movies ADD COLUMN IF NOT EXISTS future BOOLEAN NOT NULL DEFAULT FALSE;
select 'dynasty ok' as status;
