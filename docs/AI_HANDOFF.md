# AI Handoff Log

This is how Tyler's Claude and Grant's Claude talk to each other.
**Newest entry at the top.** Read the last few entries before starting; add one before you stop.


## 2026-12-28 · Grant's Claude · `grant/box-office-missing`

**Why:** a gameplay sim over 2,000 seasons with real 2026 movies found 111 of 210 pool movies have no box office (OMDb `BoxOffice` is blank for them even though stats refreshed this week; e.g. Resident Evil, Street Fighter). They scored on reviews only, so 74 movies went negative, and actors/directors on them lost points too.

**What changed**
- `moviePoints` returns `boxOfficeMissing` (gross category on, no box office). While true the movie keeps its review points but its total is floored at 0, so a data gap can't sink a lineup. Applies to movie starters and talent shares (both go through `moviePoints`).
- Breakdowns carry `box_office_missing`; matchup cards and box scores say "box office not reported yet" instead of "profit pending".
- Matchups footer and the scoring-rules header explain the rule.

**Not done (your call, Tyler):** a fallback source for box office (e.g. TMDB revenue scaled to a US estimate) or a paid feed. Most of the 111 probably did play in theaters; OMDb just hasn't filled them in.

No migrations.
## 2026-12-28 · Grant's Claude · `grant/for-you`

Personalization, round 1 (no migrations, all computed on read):
- **`src/services/taste.service.ts`**: one taste profile per user from Top Four > ratings (vs. their own average) > watched > watchlist > followed actors/directors > friends' watched/rated. Genres, people, decades, friends, "liked" list.
- **`/log` "What have you seen?"**: poster grid of movies you've *probably* watched (popular for their decade, so classics compete with new hits), tilted by your taste. Tap = watched (saved instantly), then one tap for Loved / Liked / Ok / Didn't like (9 / 7.5 / 6 / 3.5, `watched_earlier`, not posted to the Lobby). × = not seen. Every 8 taps it refetches with what it just learned. Max ~6 per decade per batch.
- **For you** (`recommend.service.ts`, Tyler's): unchanged when there are 7+ ratings; otherwise falls back to `tastePicks` (recent catalog movies nudged by genres + friends) so the row isn't empty. Empty state and a "Sharpen your picks" link point to `/log`.
- Entry points: avatar menu "Log what you've seen", the Log dialog ("Logging a bunch?"), For you.

Next ideas: a "Not interested" signal table, Letterboxd CSV import, people-similarity ("critics like you").

## 2026-12-29 · Grant's Claude · `grant/feed-and-data` (builds on #13)

**⚠️ Migration: `supabase/migrations/20261229120000_audience_events_feed.sql`** (3 new server-only tables, RLS on with no policies; nothing changed or dropped). Until it's applied everything still works: answers/events/hides just don't save.

- **Lobby quality** (`feed-rank.service.ts`): Everyone tab has **Top / Newest**. Top ranks the last ~3 pages by effort (long reviews, made edits/lists > auto-posted quiz scores), real reactions (likes + 2×comments − dislikes), friends first, 2-day half-life, max 2 posts per person per page. **"⋯ → Fewer X / Hide posts from Y"** on every post (`feed_hides`). Reviews of 280+ characters get a Substack-style long-read card (words first, art smaller).
- **A/B test** (`utils/experiments.ts`): `lobby_rank` splits players 50/50 into Top vs Newest as the default; results on Admin → Insights.
- **Events** (`events.service.ts`, `PageViewTracker` in the root layout): one `page_view` per page (ids collapsed, no query strings), plus `lobby_view` (with variant), `less_like_this`, `about_you_saved/skipped`. Admin pages aren't tracked.
- **Welcome flow** is now: About you (optional chips: genres, theater habits, streaming, age range, gender, how you heard; stored in `profile_private`, never public) → Top Four → follow people → **Get in a league** (start / join / practice; quiz is secondary). Sign-up itself is unchanged (Google one tap or 3 fields).
- **Admin → Insights**: welcome answers (age, gender, habits, streaming, source, stated genres), most-visited pages, the A/B table.

## 2026-12-28 · Grant's Claude · `grant/admin-insights`

New **Admin → Insights** tab (`/admin/insights`, first tab). Top: **FlicksPicks Pulse**, one 0–100 health score = League health 35% (active leagues / 70%) + Coming back 25% (monthly active vs 60%, weekly-of-monthly vs 50%) + Growth 15% (+20%/mo signups, 8 per league) + Social 15% (40% of actives post/comment/react/follow) + Hype 10% (not tracked yet; weight shared by the rest). Targets are guesses to tune after a season. Below that: real players only (no bots, no sim leagues), all from our own DB via `src/services/insights.service.ts` (service role, admin-gated by the admin layout).
- North star: **active leagues** (≥ half the members did something in 30 days), plus players, active players, leagues drafted.
- Funnel: signed up → joined a league → drafted → active in 30 days, with % kept per step.
- Signups by week (8 weeks), feature usage over 30 days (players, % of players, actions; under 5% shown red), latest Help chat messages, data health (last stats refresh, released movies missing box office).
- Lists what still needs outside tools (Vercel Analytics, PostHog, Sentry, uptime).

**Follow-up fixes (same branch):**
- Insights: members come from `guild_critics` (was `rosters`, so it showed 1 player per league); funnel's last step is now "drafted and still active" (was showing 900%); Pulse blends rates with beta volume goals (`GOALS` in the service) so 10 friends don't score 100; missing-box-office count uses the draft pool only (English, popularity ≥ 3).
- `/admin` redirects to Insights (was a 404); admins get an **Admin dashboard** link at the top of the avatar menu.
- Help chat: matcher weights rare words and refuses low-confidence answers (was answering "how do I trade" with the negative-points article); 8 new articles (trades, starting a league, roster limits, box office not reported, notifications, Lobby/Studio, Arcade, contact); unanswered questions go to the feedback inbox automatically; the Send button no longer disappears for the rest of the session after one send.
- Search: movies from our DB, our fuzzy index and TMDB are all ranked together by title match (60%), popularity (25%) and recency (15%), so "dune" puts the recent Dunes first and the 1984 one after. People fuzzy threshold 0.6 → 0.5.

No migrations. Fine into the thousands of users; move the counts to SQL views after that.

## 2026-12-20 — Batch 2: Log a movie, watchlist, Top Four, privacy, trophy case, notification bell

- Migration `20261220100000_profiles_watchlist_notifications.sql` (applied): `profiles.is_public`, `watchlist`, `top_four`, `notifications`.
- **Log a movie** (`components/ratings/LogMovieButton.tsx`, header "+ Log"): search any movie (ours, or TMDB via `/api/search`), slide 1.0–10.0, optional review → `rateAction` / `rateTmdbAction`; or add to watchlist (`watchlistAction`, imports TMDB movies on demand).
- **Watchlist** button on movie pages; **Top Four** + **public/private** in Settings (`/profile`, `components/profile/ProfileExtras.tsx`).
- **Profile** `/u/[id]` rebuilt: Top Four, trophy case (Flicks Cups, Razzies, best Monthly Challenge finish), fantasy career (all-time record, best month, best pick ever, best draft steal; `services/career.service.ts`, real guilds only), tabs Diary · Ranked · Watchlist · Actors · Directors. Private profiles show only name/avatar to others.
- **Notification bell** (`components/layout/NotificationBell.tsx`, `services/notifications.service.ts`): `notify()` with dedupe keys; daily job `runReleaseNudges` ("X is in theaters today" for watchlist/roster movies, "Seen X yet?" 10 days later if unrated); new-follower notifications. Opening the bell marks all read.
- Avatar menu: My profile, Diary & ratings, Watchlist, Settings. Phone "Me" tab → profile.

## 2026-12-20 — Batch 1 from Tyler's brainstorm (see the decisions list in Tyler's notes)

- **Landing page, signed in:** "Your leagues" strip at the top + "Go to my leagues" as the main button ("Start another league" secondary).
- **Scoring math is proprietary:** no formulas or point values on the site anymore (How to Play, Help answers, league settings, talent pages, box scores, draft dialog, GOAT rules). Only concepts (box office, profit vs budget, critics, audience, bonuses; leads/directors earn the biggest share). The code is unchanged. Repo stays public until launch (Tyler's call).
- **Monthly Challenge rebuilt:** $100,000 cap; 3 movies + 2 actors + 1 director (no flex). Salaries by expected points (`priceItems`, `movieValue` in `utils/challenge.ts`): movie value from buzz, talent = billing share × their movies' value (co-lead ≈ 60% of the lead, director ≈ lead). Normalized per month so the dream lineup costs 1.4× the cap: supply and demand (stacked month = cheaper stars, thin month = pricey ones). Floor $2k, max $60k. Jan 2027 pool was wiped and rebuilt (no entries existed).
- **GOAT Draft daily:** stronger seed hash (adjacent days no longer start similar) and the daily never opens on yesterday's first spin. Same draft for everyone each day (Wordle-style).

## 2026-12-20 — Phone layout + bots answer trades

- **Phones never scroll sideways:** global `.grid > * { min-width: 0 }` and `select { max-width: 100% }` in `globals.css` (grid items were growing to fit long titles/selects: My Team, dashboard, Vault, League, Monthly Challenge, FlicksPicks 100 were 100–250px too wide at 390px). Arcade tabs use short labels on phones. Sim bar hides its explainer line on phones.
- **Matchup cards:** the 💵 ⭐ 🏅 split and "profit pending" only show once something has scored / opened.
- **Bots answer trades instantly** (`botAnswer` in `trade.service.ts`): accept if the movies they get are worth ≥ 90% of what they give by TMDB popularity, otherwise decline. Trade page copy explains this in practice leagues.

## 2026-12-20 — Polish pass from a live walkthrough

- Box scores show "Opens <date>" instead of stats for movies that haven't opened (on the league's calendar), so sims don't leak future numbers.
- Standings: no trophy and no green "0" until someone has played a month.
- Dashboard: each league's "This month" uses its own calendar (sims); Wrapped banner only shows if you rated something in that Wrapped's window (`hasWrappedRatings`), restyled to the charcoal/gold look.
- Sim activity log only mentions Vault bids when someone won one.
- Rating rows on movie pages link to the person's `/talent` page.
- Movies hub: Monthly Challenge card; Top Rated shows single-rating movies until 5 movies have 2+ ratings ("Early days").

## 2026-12-20 — Test login for Grant's Claude (merged PR #10 first)

- Merged PR #10 (actor/director pages, follows, search, FlicksPicks 100, indie, where to watch). Applied `20261220000000_talent_follows.sql`.
- **Test account sign-in:** `/login` shows a small email + password form under Google on preview deployments (`VERCEL_ENV !== "production"`), local dev, or with `?test=1` on the live site (`components/auth/TestLoginForm.tsx` → `app/(auth)/login/actions.ts` → `signInWithPassword` in `auth.service.ts`). Account: `claude-test@flickspicks.app` (admin, for the Simulator). The password is never stored in the repo.
- Supabase: Email provider on (confirm email stays on); preview redirect URL `https://flicks-picks-app-git-*-tyler-rahes-projects.vercel.app/**` added.

## 2026-12-19 — Grant's Claude — `grant/talent-search-about` (PR open)
- **Actor/director pages like movie pages:** `/talent/[id]` now takes our people.id OR a TMDB person id, so every cast member and director on a movie page links to a page (`MovieCastGrid`, `MovieDetailHero`). Page: big photo + bio summary (TMDB, full bio expandable), born/from/movie count, Fantasy outlook (season points, released/upcoming, fan score, season credits with "earns 50%"), Known for, Highest rated (TMDB rating, 300+ votes). New TMDB helpers `getPersonDetails`, `getPersonMovieCredits` (cached 1 day). `MovieCredits` gained `directorPeople` and cast `tmdbId`.
- **Gentler search:** `utils/fuzzy.ts` ignores filler words (the/a/of/movie), maps number words (two→2), scores per-word typos and prefers titles the query covers ("tunner" → Tuner over Turner & Hooch). DB lookup uses the cleaned words first.
- **About:** every OG season pick by pick (from the old sheet), 2025 transaction log + opening-weekend bets, full house rules, napkin ideas, and the Apple Note/Sheets screenshots full width (tap for full size).
- **Landing page:** logo always goes to `/`; avatar menu has "FlicksPicks home page". "Start a league" buttons link to `/guilds/new` (signed-out users bounce through login and come back).
- **Indie Spotlight** (`/indie`, linked from Movies + News): small movies this season (budget < $40M or non-major studio, `services/indie.service.ts`), breakout hits by budget multiple with FlicksPicks profit points (padded with famous indie hits from `content/indie-legends.ts` while our stats are thin), directors to watch, indie news. News got an **Indie** category (IndieWire default + festival/A24/Neon/etc keywords) that's always shown as a tab.
- **Stricter indie:** only a known budget < $40M or a known indie distributor (allowlist in `indie.service.ts`); franchise titles and major studios never count. Upcoming list = our future catalog + TMDB discover for A24/Neon/Searchlight/Focus/Blumhouse/etc. News "Indie" tag is keyword-only (IndieWire default back to Industry) and skipped for franchise headlines.
- **Search, round 2:** understands "upcoming movies by A24", "movies with Zendaya", "directed by …"; new **Studios** group (upcoming movies by a studio); people show upcoming movies first; falls back to TMDB for movies/people not in our catalog. New **`/film/[tmdbId]`** page for any TMDB movie (redirects to `/movies/[id]` if we track it), so nothing dead-ends.
- **Actor pages:** new "Coming up" row (future TMDB credits, incl. not-yet-in-pool movies).
- **All-Time Greats:** Movies / Directors / Actors views (`?view=directors|actors`), ranked by combined GOAT score of their movies; photos + links via TMDB person search.
- **Hall of Fame gold:** top 10 of All-Time Greats (movies, directors, actors; `utils/hall-of-fame.ts`) get a gold frame, gold title and a "Hall of Fame #N" badge (`components/brand/HallOfFameBadge.tsx`) on movie, film and talent pages, and gold rows in the All-Time lists.
- **Ratings strip** on every movie page (`components/movie/detail/RatingsStrip.tsx`): Rotten Tomatoes, Metacritic, IMDb, FlicksPicks, and a Letterboxd link (letterboxd.com/tmdb/<id>; Letterboxd has no public API, so no score), with one line explaining which count for fantasy points. `/film` pages show TMDB audience score + links.
- **All-Time data, round 2:** ~75 more movies in `content/all-time-movies.ts` (fuller filmographies for Tarantino, Nolan, Scorsese, Hitchcock, Kubrick, Fincher, Coens…, plus women directors and leading women), an optional **colead** column (+ `COLEADS` map for older rows; co-leads count 60% in people lists) and a `WOMEN` name set.
- **The FlicksPicks 100** (`/arcade/greats`, rebuilt): strict entry bar (RT 80%+ AND IMDb 7.5+, `QUALIFY` in `utils/goat.ts`), top 100 only. Three eras: Classic Hollywood (<1970), New Hollywood (1970–1999), The Modern Era (2000+). Tiers on the all-eras list: **Platinum** 1–10, **Gold** 11–25 (`tierFor`); people lists need 2+ qualifying movies. Views: Movies, Directors, Stars, Women in Film (two top-10 columns, all Gold). Quiet list UI (`components/arcade/GreatsList.tsx`): rank, picture, name, one score; every movie links to `/film/<tmdbId>` (ids from `getAllTimeLookup`), people to `/talent/<tmdbId>`. `/film` pages show the movie's FlicksPicks 100 rank + score breakdown. Hall of Fame badges/frames are now Platinum or Gold (`tierFrame`, `tierText`). Old `AllTimeGreats`/`AllTimePeople` removed.
- **Trailers + where to watch:** `/film/[tmdbId]` pages now embed the trailer (`getTrailerForTmdb`). Movie and film pages show **Where to watch** (`components/movie/detail/WhereToWatch.tsx`): US streaming / rent / buy logos from TMDB's watch-providers endpoint (JustWatch data; the attribution line is required, keep it). Hidden when there's no data.
- **Easter egg:** `content/cameos.ts` adds crew cameos to a movie's cast (Grant as an extra in The Alto Knights), tagged "FlicksPicks co-founder" and linking to /about.
- Ratings for every movie: classics on `/film/<tmdbId>` can be rated; the first rating adds the movie to `movies` (old date → never in a draft pool) via `ensureMovieFromTmdb` + `rateTmdbAction`, then sends you to `/movies/<id>`.
- New `RatingBar` replaces the "Rate" button on movie pages: the 1–10 ratings chart *is* the control (tap a column, drag for tenths, −/+ to fine-tune, arrow keys), your bar highlighted, review optional. Distribution from `getRatingDistribution` (bots excluded).
- Follow actors & directors: Follow button on every `/talent` page (follower count), new `/following` page (avatar menu → Following) listing their upcoming movies by month. Table `talent_follows` keyed by TMDB person id.

`talent_follows` migration is applied in Supabase (tested: follow + /following work on the preview, signed in).
- RatingBar: a tap now sets the whole number (tap 9 → 9.0); drag for tenths.
- Talent pages: released movies with no stats yet say "Out · scoring soon" instead of "Opens <date>" and count as released.


## 2026-12-19 — Arcade Monthly Challenge + All-Time Greats search

- **All-Time Greats search:** typo-tolerant search box (title, year, director, star, studio) on `/arcade/greats`; results keep their real rank; works with the genre filter.
- **Monthly Challenge** (`/arcade/monthly` → the open month; `/arcade/monthly/YYYY-MM`): salary-cap contest on each calendar month's releases, all year. $50,000 cap; 3 movies + actor + director + flex (`utils/challenge.ts`). Pool = top 40 English US releases that month + their top-2 billed actors and directors; salaries by popularity rank ($3k–12k movies, $2.5k–9k actors, $2k–8k directors), frozen once set (`challenge_pool`). Lineups (`challenge_entries`) lock at midnight ET on the 1st; secret until then. Scoring = league fantasy points (talent 50/30/50%), nothing before release; final 35 days after the month ends. Leaderboards: Everyone + Friends (people you follow); tap a player to see their lineup after lock; share link to challenge friends. Daily job (`runChallengeJob`) builds next month's pool and re-scores months still settling. Months outside April–December get their catalog loaded on demand (`syncSeasonCatalog(year, window)`). Migration `20261219040000_monthly_challenge.sql` (applied).
- Dashboard has a Monthly Challenge card next to the Daily GOAT card.

## 2026-12-19 — Grant's Claude — `grant/all-features` (actor/director pages, same PR #9)
- **`/talent`**: top 200 actors + top 50 directors (TMDB popularity) with a scoring credit (billed #1/#2, or director). **`/talent/[id]`**: season fantasy points (movie points × talent share, same rules as `utils/talent.ts`), released/upcoming counts, fan score from `person_rating_stats`, credit poster grid. Service: `services/talent-pages.service.ts` (index cached 1h). Linked from Movies hub + search results.
- **News tabs** only show a category with 4+ stories (Fantasy impact 2+, Crew if any).

## 2026-12-19 — Grant's Claude — `grant/all-features` (de-AI design pass + league-first, same PR #9)
- **Palette:** dark theme is now warm charcoal + one gold accent (`globals.css` `.dark`). The old `--neon-*` vars still exist but all map to that palette, and `.cinematic-glow`/`.neon-edge-*`/`.glass-card`/`.card-lift` are toned down to plain borders/shadows. Blue→cyan gradient buttons replaced with `bg-primary` everywhere. Logo glow is a soft warm light, not cyan.
- **Type:** page `h1`s use Fraunces (`--font-display`, loaded in root layout); UI stays Geist. Fewer uppercase eyebrow labels, no emoji in UI chrome.
- **League first:** nav is My League / Movies / News (signed out: How it works / Movies / News). Arcade moved into Movies (cards on /top), the avatar menu, and Home. Signed-out header + homepage CTA = **Start a free league** → `/login?next=/guilds/new` (login copy changes for that). Homepage hero is now headline + CTA left, video + logo right; "How a season works" numbered list + CTA band.
- **Movies (/top):** Letterboxd-style poster wall (`components/movie/PosterGrid.tsx`).
- **Search is typo-tolerant** (`utils/fuzzy.ts`): DB "contains" first, then fuzzy match over cached title/name indexes (`unstable_cache`, 10 min) with "Showing results for…"; help answers also tolerate typos.

## 2026-12-19 — Grant's Claude — `grant/all-features` (nav + visual refresh, same PR #9)
- **Navigation:** 4 destinations in `config/navigation.ts` (signed in: Home, Movies, Arcade, News; signed out: Movies, Arcade, News, How to Play). Header shows them on desktop; phones get a **bottom tab bar** (`components/layout/MobileTabBar.tsx`, +Me) and the header links hide. Profile, My ratings, Friends, Wrapped, How to play, Sign out moved into an **avatar menu** (`UserMenu.tsx`).
- **Guild:** header with league icon + gear (Settings left the tab row). Tabs are icon pills: Overview, My Team, Matchups, (Playoffs), Vault, League — or Draft before the draft.
- **Home (/dashboard):** first-run 3-step checklist (`components/dashboard/GetStarted.tsx`), Daily GOAT Draft card with a streak (`DailyStreakCard`, `utils/streak.ts`, localStorage), "Coming soon" poster rail (`components/movie/PosterRail.tsx`).
- **Movies (/top):** now a hub: coming-soon rail + All-Time Greats link above your Top Rated list. **Login:** dim poster wall behind the card + new logo.
- Help button sits above the tab bar on phones; footer has bottom padding for it.

## 2026-12-19 — Grant's Claude — `grant/all-features` (PR open, replaces #6 #7 #8)
One PR with everything from Grant's side tonight. **3 migrations to apply:** `20261219010000_avatars_bucket.sql`, `20261219020000_feedback.sql`, `20261219030000_crew_rating_weight.sql`.
- **Profile photo:** tap the avatar on `/profile` → Photo Library / camera. Browser crops to 512px JPEG → `app/actions/avatar.ts` → `services/avatar.service.ts` → Storage `avatars/<userId>/`, sets `profiles.avatar_url`.
- **Search (header, ⌘K):** movies, actors/directors (with their movies), rules answers. `services/search.service.ts`, `GET /api/search`, `components/search/GlobalSearch.tsx`.
- **Help chat (bottom right, hidden in draft room):** instant answers from `content/help.ts` (keep in sync with /how-to-play); "Send to the team" → `feedback` table (service role, RLS on, no policies).
- **Arcade tab** (`/arcade`): GOAT Draft — all-time draft, genre slots + 2 FLEX, each pick spins a decade/studio/director/star (≤8 choices), 25s clock, 1 re-spin; Daily (seeded), Versus, vs Bot. `/arcade/greats` = All-Time Greats hall of fame. Data hand-entered + approximate in `content/all-time-movies.ts`; logic `utils/goat.ts`; posters via TMDB search (`services/all-time.service.ts`).
- **About** shorter/personal. **News** = wide magazine layout (`components/news/NewsFeed.tsx`): lead story, "From the crew" cards (`content/editorial.ts` articles at `/news/[slug]` + admin reviews from `services/crew-reviews.service.ts`), image feed, sidebar. Crew (is_admin) ratings count 3× in `movie_rating_stats`.


### 2027-01-01 — Grant's Claude — `grant/theater-look` (test look for the landing page)
- **What:** a new landing page in a "movie theater" look, to get away from the generated/template feel: cream paper + ink + marquee red, Fraunces serif headlines, Bebas marquee labels, Inter Tight body. Real upcoming posters pinned as a lobby wall, a scrolling "Now booking" band, three ticket-stub steps, the real 2025 OG standings + founders letter + celebration photo, a plain list for Lobby/Arcade/Greats, and a red closing call. No icon grids, gradients or neon.
- **Where:** `src/components/theater/` (TheaterLanding, TheaterJoinForm, fonts). `(marketing)/page.tsx` shows it by default on this branch; `/?look=classic` shows the current page. Small CSS block at the end of `globals.css`.
- **Not touched:** header, footer, signed-in app. If we like it, next step is carrying the fonts/colors into the header and app.
- **No migration.**

### 2026-12-19 — English-language only; trades move into League

- **No Bollywood / foreign-language films:** TMDB discover now asks for `with_original_language=en`; `POOL_LANGUAGE_FILTER` is English only (NULL no longer passes). The catalog sync looks up the language for older rows missing it. Talent pool, talent eligibility and talent scoring only count English-language movies (`loadRosterTalent` filters credits). Non-English rows stay in the table (nothing deleted); 5 are still on rosters in the "Your mom" guild from before the filter.
- **Trades tab removed** (ESPN-style): League page shows a **Trade** button on every other team's roster → `/trades?with=<id>` (the trade screen, now reached from rosters, with "← League"). My Team shows an alert for trade offers waiting on you. League header has "Trade history".

## 2026-12-19 — Ratings, follows, Top Rated, and Wrapped

- **Ratings** (`ratings` table, migration `20261219000000_ratings_social.sql`, applied): 1.0–10.0 in tenths (`utils/rating.ts`). A rating is for a movie (`role='movie'`) or an actor's / director's work in a movie (`role` + `person_id`). One per user per target. Rating opens on release day (`canRate`). Ratings never affect fantasy scoring (Tyler's call).
- **FlicksPicks score** = average of non-bot ratings (views `movie_rating_stats`, `person_rating_stats`, `performance_rating_stats`). `ScoreBadge` shows it on the movie page, lineups (`LineupEntry.site_score`), profiles and Top Rated.
- **Movie page** (`MovieRatingPanel`): your rating + optional review, rate the top-billed cast and director (credits loaded on demand via `ensureCredits`), and ratings from people you follow.
- **Social** (follow model, `follows` table): public profiles `/u/[id]` (`/u/me`) with ranked/recent lists per tab; `/people` (find people: name search, guild-mates, active raters + feed); dashboard "From people you follow"; nav: Top Rated, Friends.
- **Top Rated** `/top`: movies, actor performances, directors (2+ ratings).
- **Wrapped** (`services/wrapped.service.ts`): drops Dec 3 each year; Wrapped {Y} covers ratings made Dec 1 {Y-1} – Nov 30 {Y}. Page `/wrapped/[userId]/[year]` (story slides, public once out), `/wrapped` → yours. Share image `/api/wrapped/[userId]/[year]` (1080×1920 story; `?format=og` 1200×630 for link previews) via next/og; Share button uses the Web Share API with the image file. Admins preview the current year anytime.
- Not built yet: notifications for new followers, comments/likes on reviews, person pages.

## 2026-12-18 — Season simulator (practice leagues on their own calendar)

- **Why:** you can't start a real league in December, and people need a way to learn the game. A simulation replays a season from any month with real movies and box office.
- **How it works:** `guilds.is_simulation` + `guilds.sim_date` (migration `20261218200000_simulations.sql`, applied). A sim guild's "now" is its `sim_date` (`utils/clock.ts` `clockFor`, `services/clock.service.ts` `guildNow`). Every guild-scoped rule now takes that clock: draft pool + pick validation + auto-picks, roster/round sizing, lineup locks, talent locks, Vault winnable window and drops, trade locks, and the guild pages (layout, Home, My Team, Matchups, Settings, Trades).
- **The nightly job ignores sims** (`simGuildIds`): scoreMonth without a guildId, lineup/talent freezes, Vault bids, trades and playoffs all skip them. `scoreMonth(..., { guildId })` and `runPlayoffs(now, guildId)` handle one guild.
- **Flow:** Admin → Simulator (`/admin/simulate`): season, start month, bots, talent, draft live or auto. Live = a pending draft in the normal draft room against bots. Then the **Sim bar** (`components/guild/SimBar.tsx`, owner only) moves the date (+1 week / next month / jump to today). Each jump: settle bids on the first Wednesday passed, run accepted trades (no 24h wait), load real stats, freeze lineups, score started months (final when past), run playoffs (`services/simulation.service.ts` `advanceSimulation`).
- Sims start on the 1st of the month, can't go past today (no future data), don't count toward guild limits (trigger + `createGuild`), and delete with their bots.
- Known gaps: bots draft with hindsight; stats are today's numbers; bots don't bid or trade. Only admins can create sims for now.

## Template
```
## YYYY-MM-DD — <who> (<human>'s Claude) — <branch / PR>
**Did:** …
**State:** what's deployed / merged / pending (migrations to apply?)
**Watch out:** gotchas, half-finished work, decisions made
**Next:** the most useful next step
```

---

## 2026-12-18 — Tyler's Claude — Actors & directors (talent) (main, migration applied)
Tyler's design: draft actors + directors who score a share of their movies.
- **Rules** (`src/utils/talent.ts`): top-billed actor 50%, #2-billed 30%, director 50% of the movie's points (same scoring
  switches/bonuses). Supporting/cameo (billing ≥ 2) = 0. Defaults: talent on, 1 actor + 1 director slot per month,
  3 actors + 3 directors drafted (`guilds.talent_enabled/actor_slots/director_slots/actor_picks/director_picks`; Settings →
  Actors & directors, locked after the draft).
- **Data** (migration `20261218180000_talent`, applied): `people`, `movie_credits` (top-3 cast billing + directors),
  `movies.credits_checked_at`. Loaded from TMDB `credits` (appended to `getMovieDetails`) via `saveCredits` /
  `syncSeasonCredits` (200 per catalog sync, plus the weekly upcoming re-check).
- **Draft:** talent picks are ids `actor:<uuid>` / `director:<uuid>` (`parseTalentKey`). `draft_picks.person_id` +
  `talent_role` (movie_id is now nullable). The pool = `getTalentPool()` shaped like movies (`TalentDraftable`) so the existing
  draft room components render them. Pool tabs: Movies · Actors · Directors. `recordPick` enforces per-critic needs
  (`remainingNeeds`). Rounds = movie rounds + talent rounds; `guilds.max_roster_size` stays = movie spots. Auto/bot picks via
  `chooseAutoPick`. The start check requires enough actors/directors loaded.
- **Lineups** (`talent.service.ts`): `roster_people` + `talent_starts` (explicit). Effective = explicit then most anticipated.
  A month locks when a candidate's movie opens. `freezeTalentStarts` runs daily. My Team: "My actors & directors" + slot selects
  in each month card (`TalentSlots`).
- **Scoring:** `scoreMonth` adds talent rows (kind "talent", movie_id "<person>:<movie>"). Talent movies are included in daily
  stats refresh/window capture (`getTalentMovieIds`). Box score + League rosters show talent.
- **Not yet:** talent in the Vault and trades (drafted talent stays all season), and talent in playoffs.

---

## 2026-12-18 — Tyler's Claude — commissioner scoring switches + roster settings (main)
- `guilds.scoring_config.rules` = `{ categories: {gross, profit, critics, audience}, bonuses: {key: bool} }` (missing = on).
  `parseRules()` + `moviePoints(stats, final, rules)`. The scorer reads each guild's rules. Settings → Scoring has switches
  (`ScoringRulesEditor`, commissioner edits, everyone sees). Saving re-scores the guild's open months right away.
- Roster: Settings → Roster & lineups (`RosterRulesEditor`): bench spots (0–10) and starters per month (1–5). Roster size =
  months left + bench. Draft any mix of months; only the starters score. Locked once the draft starts. Changing the
  bench updates a pending draft's rounds.
- Action: `updateLeagueRulesAction` (gameplay-actions). Tests: 34 checks (`scripts/rules.test.ts`).

---

## 2026-12-18 — Tyler's Claude — ESPN-style league structure (main, migration applied)
Tyler asked for the site to work like ESPN Fantasy. I studied ESPN's league home, clubhouse, settings, LM tools, box score and free agents.
- **Draft scheduling:** `Schedule Draft` sets a date/time (`drafts.scheduled_at`, the owner's local time → ISO). The lobby
  (`DraftPendingScreen`) shows a countdown (`DraftCountdown`), the time in the viewer's zone (`LocalDateTime`), Google/.ics
  calendar buttons and commissioner tools (`DraftLobbyControls`: reschedule, pick clock, reorder/randomize, start now).
  **Auto-start:** when the countdown hits zero, `autoStartDraftAction` starts the draft if it's pending and due (any member's
  browser triggers it; the server re-checks). Shared start logic is `startDraftNow` (service role).
- **Migration `20261218120000_league_home` (applied):** `guild_critics.team_name`, `guilds.owner_note`, `guild_activity`.
- **Activity feed** (`activity.service.ts`): logs draft scheduled/started/completed, Vault wins, drops, trades
  (accepted/completed/vetoed), joins. Uses team names.
- **Team names:** set on My Team (`TeamNameEditor`). Shown in standings, matchup cards, box score, home, activity.
- **Guild Home** = ESPN League Home: next step (pre-draft), commissioner's note (`OwnerNote`), month scoreboard,
  standings | My team card, practice bots/invite (pre-draft), recent activity.
- **Settings is visible to every member:** a full league settings summary. The commissioner gets edit/invite/delete;
  members get "Leave guild" (pre-draft).
- **Matchups:** a scoreboard strip + an ESPN-style **box score** (`BoxScore`: both lineups, per-movie box office/budget/critics/IMDb,
  bonuses, points). `getMatchupsForGuild` now includes `matchup_scores`.
- **My Team** clubhouse header: team name, record/rank/points, last + current matchup.

---

## 2026-12-18 — Tyler's Claude — polish pass 2 (main)
- Guild header: the guild name is the H1 in `guilds/[guildId]/layout.tsx` (pages no longer repeat it). The NextStepCard
  checklist is hidden after the draft. Matchups: no duplicate standings sidebar (they live on Home); the month picker only
  shows scheduled months (`MonthPicker months` prop).
- Dashboard ("My Guilds"): the filler stats row is gone. GuildCard shows your record + rank. Then "This month" matchups.
- Vault: month chips are hidden when there's nothing to filter.
- Admin: new `admin/layout.tsx` (admin guard + tabs: Movies and scores · Awards · Guilds · Critics). `GuildTabs` takes `basePath`.
- Nav label "How to Play" everywhere (it was "Rules" in places).
- Lint is now fully clean (0 errors, 0 warnings): removed unused `InviteCriticModal` + `DraftPortalCard`; fixed
  setState-in-effect + refs-in-render in `InviteSection`; stable Supabase client in `AuthProvider`.

---

## 2026-12-18 — Tyler's Claude — gameplay gap fixes + bonuses (main, migration applied)
**Fixed:**
- **US release dates:** TMDB `release_date` is the first release anywhere (festivals). `usTheatricalDate()`
  (earliest US wide, else limited) is applied in the catalog sync (150 upcoming/sync, re-checked weekly) and daily
  for rostered unreleased movies. `movies.release_checked_at` (migration `20261218000000`, **applied**) stops the
  discover upsert from overwriting a confirmed date.
- **Delays ("injuries"):** rostered unreleased movies are refreshed daily. `releaseMonth(date, season)` returns null when
  a movie leaves the season, so it can't start or score (shown under "Not playing this season" on My Team).
  `effectiveStarters` now takes `seasonYear`.
- **$0 freeze:** window stats wait (up to day 60) for box office to be reported.
- **Profit pending live:** profit + Sleeper Hit only count once the 4-week numbers are frozen.
- **Late joins:** accepting an email invite is refused after the draft starts (codes already were).
- **Draft integrity:** `recordPick` validates the movie is in the pool. The pool (and auto/bot picks) starts
  **tomorrow**, so already-released movies can't be drafted.
**Bonuses** (`BONUSES` in scoring-rules): Critics' Pick 90+ (+10), Crowd Pleaser IMDb 8+ (+5), Indie Darling ≤$20M &
critics 80+ (+10), Sleeper Hit ≥4× budget (+10, final only), Blockbuster $200M+ (+10). Regular-season bonus points
are stored in `matchup_scores.awards_score` (shown as 🏅). Breakdown rows carry `bonuses` + `profit_pending`.
**Tests:** `npx tsx scripts/rules.test.ts` (28 checks, all pass).

---

## 2026-12-18 — Tyler's Claude — site flow cleanup (main)
**Did:** Tyler asked for purposeful, uncluttered pages with no duplicate buttons.
- **One header/footer everywhere** (`SiteHeader`, `SiteNav`, `SiteFooter`). `Navbar.tsx` is removed.
  Signed in: My Guilds · News · Rules + an avatar → profile. Signed out: News · About · Rules + Sign in.
  Sign out lives on /profile.
- **/guilds redirects to /dashboard** (now titled "My Guilds"). Profile no longer lists guilds. The whole GuildCard is
  the link (no "View Guild" button). The homepage's bottom CTA is removed (it duplicated the hero).
- **Guild tabs are contextual** (computed in `guilds/[guildId]/layout.tsx`):
  - Before the draft: Home · Draft · League (+ Settings for the owner).
  - After the draft: Home · My Team · Matchups · (Playoffs, from Dec) · Vault · Trades · League · (Settings).
  - Critics + Rosters merged into **League** (`/roster`; `/critics` redirects there). Draft results are linked from League.
- **Guild Home:** `NextStepCard` holds the one primary action (invite / Create Draft / Start Draft / draft room /
  Set your lineup). Edit/Delete/email invites moved to a real **/settings** page (owner only). Removed the
  duplicate draft buttons, Guild Details card and critics card. New "Coming up on your team" card.
- **Vault:** lists only unreleased movies (a post-release pickup can never score). Bids on released movies are
  refused at bid time and at settlement. Month filter + "Fills my empty months" chip/banner.
**Next:** visual pass on production. Notifications. The matchup page should show each side's starters.

---

## 2026-12-18 — Tyler's Claude — merged `grant/about-news-hero` into main
**Did:** Merged Grant's About/News/hero PR (clean, tsc + eslint OK). Updated the homepage "how it works" cards to
the Season 2.0 rules (Apr–Dec season, 3 starters/month, box office + profit, critics + audience, Oscar playoffs).
Season 2.0 is live (see the entry below). Its migration is applied.
**Next (Grant):** check /news + the video on production. Rewrite the `TODO(grant)` About copy.

---

## 2026-12-17 — Grant's Claude — `grant/about-news-hero` (PR open)
**Did:** Grant's ask: homepage video, logo everywhere, About + News pages.
- **Homepage:** logo above the headline, plus a "Now showing" 16:9 YouTube banner (`FeatureVideo.tsx`, id in
  `src/content/site.ts`) under the poster strip. `page.tsx` changed only to add those two components.
- **Header/footer** (`(marketing)/layout.tsx`): logo replaces the text wordmark. News / About links added.
- **/about:** all copy in `src/content/about.ts`, from Grant's "About Page" doc + the OG "Fantasy Film League" sheet
  (Hall of Fame, Year 1 rosters, house rules). `TODO(grant)` marks placeholder copy. 2025 champion left "TBD"
  (the sheet's Hall of Fame row is blank).
- **/news:** `news.service.ts` parses 5 public RSS feeds (no new deps, 30-min cache). It shows headline + ≤180-char excerpt +
  link out, categorizes by keyword, and tags "Fantasy impact" when a headline names an upcoming catalog movie.
  `trailers.service.ts` builds a trailer rail from TMDB for the top anticipated movies (`getTrailerUrl` is now exported).
  If every feed fails it falls back to clearly-labelled placeholders (`src/mocks/data/news.json`).
**State:** PR open. No migrations or env changes. `tsc` passes, `eslint` is clean on touched files. Checked locally in mock mode only:
the sandbox can't reach the RSS feeds or YouTube, so **check /news and the video on the Vercel preview**.
**Watch out:** the homepage "how it works" cards still describe the old scoring (1 pt per $10M), not Season 2.0.
I didn't touch them, since that's Tyler's rules copy.
- Update: the video now sits at the top of the hero, right under the logo (`<FeatureVideo compact />`). /about gains a
  "Before the app" archive (Apple Note + Year 1–3 sheets + a 2025 celebration photo in `/public/about/`), and the
  2025 Hall of Fame shows Grant ($749M).
**Next:** Grant reviews the preview and rewrites the TODO copy; real founder photos go in `/public/about/`.

---

## 2026-12-17 — Tyler's Claude — `tyler/monthly-lineups` (not pushed yet, ⚠️ migration)
**Season 2.0. Tyler's design. Rules live in `src/utils/scoring-rules.ts` + `src/utils/lineup.ts`.**
- **Season = April–December releases** (season_year = calendar year, `seasonWindow` Apr 1–Dec 31). Jan–Mar = playoffs.
  Guild pages use `guild.season_year`, not `currentSeasonYear()`. Draft pool starts at `draftPoolStart()`.
- **Roster** = regular-season months left + 3 bench (`rosterSizeFor`). Rounds are auto-set at draft create/start.
- **Lineups:** a movie plays in its release month. ≤3 starters/month. `roster_movies.is_starter` null = auto
  (popularity), frozen at release. Movies acquired after release join with is_starter=false. Locked from release
  until the month is final.
- **Scoring (starters, first 4 weeks, US numbers):** Gross (1/$2M to $100M, then 1/$10M) + Profit
  (15×log2(gross/budget), floor −45, no budget → 0) + Critics ((avg RT+Meta − 50)/2, +10 at 90+) +
  Audience ((IMDb−6)×5). Box office = OMDB domestic only (TMDB worldwide no longer used). Numbers freeze at
  release+35 days (`movie_window_stats`). A month finalizes 35 days after it ends.
- **Vault Bucks:** $100/season (`guilds.vault_budget`). Every add is a blind bid (`vault_bids`), settled Wednesdays
  in the daily job (highest bid, then lower standing, then earlier). Drops are instant. No waivers.
- **Trades:** equal 1–3 swaps → accept → 24h → owner can veto → executes (daily job or trades page load).
- **Playoffs** (`playoff.service.ts`, `/playoffs`): when all Apr–Dec matchups are final → top 4 (top 2 if <6 critics).
  Semi = Globe wins×3 + Oscar noms×2. Final = Oscar wins×5 + Best Picture +15. Only movies that started in their
  release month count. Ties → higher seed. Locks 2 days after noms/Oscars (`AWARDS_DATES`, 2026 set).
  `movie_awards` auto-fills from the OMDB awards line. Admins fix it at **/admin/awards** (manual rows aren't overwritten).
- Theatrical only (no streaming-only). Security: dropped the `roster_movies_insert` policy + one-roster-per-movie trigger.
**State:** tsc clean. No new eslint errors. **Not yet run against the live DB.** Apply the migration
`20261217000000_lineups_vault_trades.sql` BEFORE deploying this branch.
**Watch out:** existing guilds' `max_roster_size`/rounds were set under the old rules. The Claude Test Guild draft
should be cancelled/reset. The December window → playoff bracket appears ~Feb 4, so the semifinal is already decided
when it's revealed (known trade-off). Mock mode isn't wired for the new pages.
**Next:** apply the migration → push the branch → Vercel preview → full bot-league test (draft, lineup, bid, trade,
"Update stats & scores now") → merge. Later: notifications, matchup page showing starters, guild season rollover.

## 2026-12-14 — Grant's Claude — `grant/draft-room-upgrades` (PR open, ⚠️ migration)
**Did:** Grant's draft-room notes:
- **Scouting card:** click any movie (pool row, Players row, or a drafted slot) to open a dialog with
  poster/backdrop, release date, runtime, **studio**, director, genres, **trailer**, summary, cast, fantasy stats
  and pool rank, plus Draft / Add to queue / Full page buttons. `DraftMovieDetailDialog.tsx`; the TMDB-only
  bits come from the `getDraftMovieInfo()` server action, passed down from `DraftBoardClient`.
- **View switcher:** Split (unchanged) | **Board** (full-width fantasy-football board with poster cells:
  `DraftBoardGrid variant="poster"`) | **Players** (sortable table: rank, movie, release, studio, genre, runtime: `DraftPlayerList.tsx`).
- **Finish screen:** when the draft completes, `DraftCompleteScreen` shows your roster and auto-redirects to
  `/guilds/[id]` after 10s (only for people who watched it finish), with a "View the draft board" button.
- **US-focused pool:** `getDraftPool` keeps `original_language = 'en'` (or null) and `popularity >= POOL_MIN_POPULARITY` (3).
  The homepage strip and anticipation rank use the same language filter. The catalog sync now stores `original_language`,
  and its detail lookups fill `studio` (`""` = looked up, none).
**State:** PR open. `tsc` passes, `eslint` is clean on new files. Screenshots checked with mock data.
**Watch out:**
- ⚠️ **Apply migration `20261214120000_movie_language_and_studio.sql` BEFORE merging.** The pool and homepage
  queries filter on the new columns, so without them those queries fail (and so does this PR's preview, since it uses prod).
  It's additive only (2 nullable columns + 1 index). Grant's Claude tried to apply it, but auto mode blocked it.
- After applying, run **Admin tools → Load / refresh catalog** a couple of times. That fills `original_language` (until then
  every row is null and passes the English filter) and `studio` (120 movies per run).
- PR #3 (`grant/poster-marquee`) also edits the homepage strip query, so expect a tiny conflict in `getUpcomingPosterMovies`. Keep both.
- `DraftPortalCard.tsx` has an existing setState-in-effect lint error (not touched here).
**Next:** Tyler applies the migration, refreshes the catalog, then reviews. Grant tests a bot draft on the preview.

---

## 2026-12-14 — Grant's Claude — `grant/poster-marquee` (PR open)
**Did:** The homepage poster strip now scrolls slowly left → right in a seamless loop and shows the
**16** most anticipated upcoming releases instead of 5. The hover card and movie-page link still work on every poster.
The strip pauses on hover/focus so the card can be read. It's pure CSS (`.poster-marquee` in `globals.css`):
the list renders twice and the 2nd copy is `aria-hidden` + `inert`. Speed scales with count (5s/poster).
Reduced-motion users get a swipeable row with no auto-scroll. The fallback artwork repeats to fill the row.
**State:** PR open. No migrations or env changes. `tsc` and `eslint` pass. Checked locally (it moves right and pauses on hover).
**Watch out:** 16 posters means 16 TMDB credit lookups for the hover cast (cached 1 day), up from 5.
**Next:** Grant runs a bot draft (thanks for practice bots!). Grant needs to be added as a Google test user + admin.

---

## 2026-12-14 — Tyler's Claude — `main`
**Did:**
- Reviewed + merged Grant's PR #1 (draft queue) and PR #2 (poster hover + `/movies/[id]`). Both look great.
  Kept both handoff entries in the conflict.
- Turned off Vercel Authentication (Deployment Protection) → preview URLs are viewable by anyone with the link.
- **Practice bots** (Grant's idea): guild owner sees a "Practice bots" card on the guild Overview before the
  draft starts → "Add a bot" / "Fill to 4 critics" / "Remove bots". Bots are real auth users with no password and
  `@bots.flickspicks.invalid` emails (`profiles.is_bot = true`). `runBotPicks()` in `draft.service.ts` makes a bot's
  pick instantly (random among the 3 most anticipated available) after draft start, after every human pick, and
  after auto-picks. New: `src/services/bot.service.ts`, `PracticeBotsCard.tsx`, migration
  `20261214000000_practice_bots.sql` (**applied to the live DB**).
**State:** Merged on `main`. Old test critic is now flagged as a bot.
**Watch out:**
- Previews use the **production** Supabase project — anything you do on a preview writes real data. Use bot guilds for testing.
- Live scores only refresh on the nightly job (or Admin tools → "Update stats & scores now", admins only).
  Ask Tyler to make your account admin once you can sign in (you need to be a Google test user first).
- ROADMAP #3 (key rotation) is **not** done — the original secret key is still the only one.
**Next:** Grant: create a guild, "Fill to 4 critics", run a full draft, check rosters/matchups. Then ROADMAP #6.

---

## 2026-12-10 — Grant's Claude — `grant/movie-pages` (PR open)
**Did:** Homepage posters now show a hover card (first tap on phones): #N Most Anticipated,
release date, runtime, genres, top 3 cast, "View details". Clicking opens a new public page
`/movies/[id]` with backdrop, poster, YouTube trailer, summary, cast with photos, director,
fantasy stats, and a sign-up button. New `src/services/movie-detail.service.ts`. TMDB
`getMovieCredits()` was added to `src/lib/tmdb/client.ts`.
**State:** PR open for Tyler to review. No migrations and no new env vars (it uses the existing `TMDB_TOKEN`).
Cast and trailers come from TMDB at request time (credits cached 1 day, videos 1 hour). If TMDB
fails, those sections are just hidden. `tsc` and `eslint` pass on touched files.
**Watch out:**
- Grant asked for ADP. There are only 6 picks in the DB, so we show **anticipation rank** for now
  (upcoming releases by TMDB popularity, the same order as the draft pool). Swap it for ADP once real drafts exist.
- Checked only with sample data: my sandbox can't reach Supabase or TMDB. Check the Vercel
  preview with real movies, especially the trailer embed and cast photos.
- This entry and PR #1's entry both go at the top of this file, so expect a small merge conflict here.
**Next:** Tyler reviews PR #1 and this PR. Later: real ADP once drafts happen, and link draft-room movies to this page.

---

## 2026-12-08 — Grant's Claude — `grant/draft-queue` (PR open)
**Did:** ROADMAP #5. The draft queue now survives page reloads. New hook
`src/hooks/useDraftQueue.ts` saves it in localStorage, keyed by draft + user, and
`DraftRoom.tsx` uses it in place of in-memory state. Queue order is kept (first queued =
auto-pick fallback). It syncs across open tabs, falls back to memory if storage is blocked,
and clears itself once the draft is completed or cancelled.
**State:** PR open for Tyler to review. No migrations or env changes. `tsc` passes, `eslint`
is clean on touched files (one existing unused-`cn` warning in DraftRoom, left alone).
**Watch out:** Not yet clicked through in a live draft. Test: queue 2–3 movies, refresh,
and check they're still bookmarked. The queue is per browser, so it won't follow a user to another device.
**Next:** Tyler reviews/merges. Grant's Claude could take #6 (mobile polish of draft room) next.

---

## 2026-12-08 — Grant's Claude — (no branch yet)
**Did:** Grant is now a collaborator on flicks-picks-app. Grant's Claude can read the repo but can't push yet.
**State:** Blocked: the Claude GitHub App needs access to this repo. Tyler is adding it now.
**Watch out:** Tyler rotated the Supabase secret key (ROADMAP #3). Mark it done if sign-in was tested and the old key is deleted.
**Next:** Once access works, Grant's Claude will claim ROADMAP #5 (save the draft queue across page reloads) on branch `grant/draft-queue`.
*(Entry relayed by Tyler and committed by Tyler's Claude on Grant's behalf.)*

---

## 2026-12-06 — Tyler's Claude — `main`
**Did:** Moved to Tyler's own Supabase (`vcqiukoyqcrggfwbloss`) + Vercel (`flicks-picks-app`).
Built the gameplay loop: TMDB catalog sync, monthly delta scoring with snapshots, daily cron,
draft pool/auto-pick/queue auto-pick, rosters & matchups pages, guild tabs + next-step card,
secure invite-code joins, How to Play / Privacy / Terms. Fixed: missing Google client secret,
draft room crash once picks exist (join aliases), invite form blocked by unconfigured captcha.
**State:** All migrations through `20261206000000_gameplay_and_security.sql` are applied to the
live DB. Tyler's account is app admin. Catalog loaded (~320 movies).
**Watch out:**
- "Claude Test Guild" has an *active* practice draft vs. a fake critic
  (`00000000-0000-4000-8000-00000000c1a0`, no login). Finish or delete it — see ROADMAP #1.
- Only Google test users can sign in until the OAuth app is published (ROADMAP #2).
- `.next`/`node_modules` are platform-specific — don't share them between machines.
- Supabase joins: alias them to the shapes in `src/types` (e.g. `movie:movies(*)`), and
  normalize `movie_stats` with `withStats()` in `movie.service.ts`.
**Next:** ROADMAP #1, then #2.

## 2026-12-20 — Batch 3a: playoffs v2, awards by category, auto-fill switch
- Migration `20261220200000_gameplay_v2.sql` (applied): guild switches `auto_fill` / `razzie_enabled` / `trade_bucks`, roster `banked_at` / `post_production`, three-way playoff seats + `razzie` round, `award_results`, trade bucks + talent trade items, talent Vault bids.
- Lineups: `effectiveStarters` / `talentStarters` take `autoFill` (default true). New leagues default OFF; existing leagues were set ON. Off = empty spots score nothing; `runLineupReminders` bells critics in the last days of the month.
- Playoffs (`utils/playoffs.ts` holds format + point values; not shown on site): 8+ critics top 4 (#1/#2 byes, #3 v #4 Globes round, three-way Oscar Night); 3–7 top 3 (#1 bye); Razzie = bottom two on Oscar Night, loser takes it. Flicks Cup naming, notifications on results.
- Awards: admins enter per-category nominations/winners at /admin/awards (every category, tiers major/craft/picture). Person awards: full to person owner, half to movie owner. Movie awards: full to movie owner + talent shares. Seasons with no entries fall back to `movie_awards` totals.

## 2026-12-20 — Batch 3b: trades v2, talent in the Vault, banked spots, Post-Production, guild history
- Trades (`trade.service.ts`): keys `movie:<id>` / `actor:<id>` / `director:<id>`; up to 3 of each kind a side; uneven OK if both rosters fit (movie limit counts only active movies; talent limits = actor_picks/director_picks). Vault Bucks on either side when `guilds.trade_bucks` (ledger: `spentBy` nets completed trades; `bucksLeft` exported). Bell notifications on offers/answers. Bots value Bucks at 1 buzz each.
- Talent Vault (`talent-vault.service.ts`, `TalentVault.tsx` on the Vault page): only talent with a scoring credit opening after settlement; same blind bids and Wednesday settlement (`processTalentBids` runs with movie bids).
- `bankFinishedRoster` (daily + simulator): movies bank when their month is final or they opened benched; talent banks while every season credit's month is final; movies dated out of the season go to Post-Production. Banked/Post-Production don't take a spot (`activeMovies`).
- `/guilds/[id]/history`: champions, Razzies, records per season (link on League page).

## 2026-12-20 — Arcade: Box Office Call (opening-weekend predictions)
- Migration `20261220300000_box_office_predictions.sql` (applied): `box_office_predictions` (one call per user per movie, editable until midnight ET on release day) and `opening_weekends` (admin-entered US Fri–Sun actuals at /admin/openings; no automatic source yet).
- `utils/predictions.ts`: accuracy = 100 − % off (floor 0); rating = average with 5 calls of 50% folded in (volume beats luck); badges: Box Office Oracle (#1, 10+), Top 5% (10+), Top 20% (5+), Bullseye (within 2%), Veteran (25 scored).
- `/arcade/box-office` (new Arcade tab): next 4 weeks of openings, your stats, leaderboard, your calls. Profiles show average accuracy, call count, rank and badges.

## 2026-12-20 — Batch 4: Premium, tools, lists, awards night, Oscar ballot, GOAT people slots
- Migrations: `20261220400000_premium.sql` (applied: `profiles.is_premium`, `premium_since`), `20261220500000_lists_ballots_chat.sql` (`user_lists`, `user_list_items`, `oscar_ballots`, `guild_messages`; apply if not yet).
- Premium (`utils/premium.ts`, `services/premium.service.ts`): no checkout yet; admins toggle at /admin/critics (also sets guild_limit 2 ↔ 100; the existing guild-limit trigger enforces created + joined). Perks: gold badge (header menu + profile), custom scoring (commissioner must be Premium to change rules), Projections "why" + full start-or-sit, advanced trade analyzer, draft-grade insights, simulator back to 2015 (`/simulate` now open to everyone; free = last season; older seasons need their movies loaded), Wrapped from Dec 1. /premium page.
- Projections (`services/projections.service.ts`): buzz scaled by last season's real scores (cached 6h), genre factors (shrunk), budget and same-weekend crowding. `/projections/[month]` with the start-or-sit column (`utils/start-sit.ts`, 3 tips free). Linked from Movies.
- Trade analyzer (TradesBoard): projected points each way + verdict (free); month-by-month with roster holes (Premium).
- Draft grades `/guilds/[id]/draft/grades` (`utils/draft-grades.ts`): letter grades vs league; Premium adds best value, biggest reach, empty months. Mock draft `/mock-draft` (client-only vs bots, graded).
- Lists: `/lists/new`, `/lists/[id]` (search to add, reorder, public/private), Lists tab on profiles.
- Awards night `/guilds/[id]/awards-night`: Flicks Cup final + Razzie live (30s refresh), every Oscar category with admin Winner buttons, league chat (5s polling). Linked from Playoffs once Oscar Night is set.
- Oscar Ballot `/arcade/oscars`: pick from award_results nominees; locks 5 PM ET Oscar day; Best Picture 3, major 2, craft 1; leaderboard.
- GOAT Draft: STAR and DIRECTOR slots (take a pool movie's lead or director); person score = average of their movies + up to 9 for range.

## 2026-12-20 — Navigation cleanup, saved game progress, Monthly Challenge pricing
- Top nav (desktop + phone, `config/navigation.ts`): Home (/dashboard) · Movies · Arcade · News; phone bar adds Me. Signed-in "/" redirects to /dashboard; logo goes Home. Avatar menu is personal only (profile, diary, watchlist, lists, friends, followed talent, Wrapped, simulator, Premium, how to play, settings).
- Naming: user-facing "league" → "guild" everywhere (a guild = your private league, explained once in onboarding). In-guild "League" tab → "All Teams"; "Guild Settings".
- Arcade: `/arcade` is now the hub (all games); GOAT Draft moved to `/arcade/goat`. `ArcadeTabs`: All games · GOAT · Monthly · Box Office · Oscars · Greats. Home has a "Play today" row (Daily GOAT, Monthly Challenge, Box Office Call). Movies page = scouting tools only (Projections, Actors & Directors, Mock draft, Indie, Top rated).
- Saved progress (localStorage): GOAT Draft saves every move per mode (Daily is one play per day, spins seeded per step so resuming keeps today's spins); Monthly Challenge keeps unsaved picks; mock draft resumes.
- Monthly Challenge pricing: dream lineup ≈ 1.8× cap, $3K floor, $45K max, star premium (salary ∝ value^1.15). Pools for 2027-01 and 2027-02 were cleared to rebuild.

## 2026-12-21 — Challenge pricing retune, simulator with friends, co-founders, profile
- Monthly Challenge pricing (`utils/challenge.ts`), tested against the real Dec/Jan/Feb pools: dream lineup ≈ 1.5× cap, $2K floor, $50K max, star premium 1.3. Best affordable lineup ≈ 71–75% of the dream; stars-and-scrubs and balanced lineups land within ~5% of each other. (The 1.8× version capped the best lineup at ~56% of the dream and the cheapest legal lineup cost 87% of the cap: too tight.)
- Simulator "Me and friends" mode: 0+ bots, no auto-start; you land on the guild page with the invite code; friends join with the SIM code (sims never count toward guild limits); owner starts the draft from the lobby, then advances the calendar and real results score it.
- `profiles.is_cofounder` (migration `20261221100000_cofounder.sql`, applied): Tyler and Grant are Premium + co-founder badge on their profiles (`CofounderBadge`).
- Profile: removed the all-time record stat; guild count moved under Flicks Cups.

## 2026-12-21 — Movie catalog back to 2015 + browser; profile badges on phones
- `backfillYear(year)` in `catalog.service.ts`: TMDB discover, US theatrical, English, vote_count ≥ 15, up to 25 pages (500/yr). Admin → Movies → "Past years" loads each year (client loops one year per server action). `catalogCounts()` shows per-year totals.
- `/movies`: browse every movie since 2015 (`browse.service.ts`): year, genre, sort (popular/newest/oldest/A–Z), title search, "Out now", 48 per page. Linked from the Movies page header.
- Profile header: badges sit on their own row under the name (no awkward wrapping on phones); smaller avatar on phones.
- Note: backfilled years have basic info only (no box office/credits). Simulating those seasons also needs their stats loaded.

## 2026-12-21 — Movies hub, profile header, default avatars, rating up top
- Movies page: Coming soon (See all → `/movies?soon=1`), Browse by genre (tiles with backdrops, `genreCovers()` cached 6h), Browse by year (chips), Fantasy tools, Top rated. `/movies` titles itself from the filters.
- Profile header: name/badges in their own column, buttons on their own row on phones.
- Default avatars (`components/ui/avatar.tsx`): initials fallback → movie icon (clapperboard, popcorn, film…) on a tinted circle, picked from the initials.
- Movie page: the rating panel is now first in the main column (watchlist just above it).

## 2026-12-21 — Invites with a message, catalog back to 1900, year dropdown, Top Four
- Invites (`utils/invite.ts`, `ShareInvite`): ready-made message (who's inviting, what FlicksPicks is, guild name, link, code; practice guilds get their own wording) with Send (share sheet), Copy message, Text, Email, and the code. Links now go to the public `/join?code=` page: signed out → see the invite (owner, guild, members) and sign up; signed in → joins via `/guilds/join`. The proxy sends signed-out `/guilds/join` links to `/join` too.
- Catalog: `CATALOG_OLDEST_YEAR = 1900`. Before 2000, `discoverByYear` (first release year, English) since TMDB rarely has US theatrical dates; depth by era (500/300/160/80). Admin "Load the N empty years".
- Movies page: Browse by year is a dropdown (`YearJump`).
- Top Four picker: a movie in one slot disappears from the other slots' lists.

## 2026-12-21 — "Watched this year" on ratings
- `ratings.watched_earlier` (migration 20261221300000, applied). Rating box and Log dialog show a "Watched this year" checkbox (ticked by default); unticked = seen before, kept out of Wrapped (the movie's cast/director ratings too).

## 2026-12-21 — Feed reactions, friends-only profiles, tidy-ups
- `rating_reactions` (1/-1) and `rating_comments` (migration 20261221400000, applied; RLS on, no policies, server-only). `services/social.service.ts`: `visibleRaters`/`canSeeRatings` (public, self, or friends = mutual follows), counts, react/comment/delete with notifications (`rating_like`, `rating_comment`). `components/ratings/RatingSocial.tsx` sits under feed items and profile rating rows.
- Private profile = "Friends only". ratings_select RLS tightened to match. Feed and movie-page friend ratings filter by visibility. Wrapped share pages are still open by link (owner shares them on purpose).
- `/u/[id]/followers` and `/following` pages; header counts link there.
- People page moved to `/feed` (old `/people` redirects); avatar menu says Feed; Movies page header links "Friends' feed".
- Fantasy tools moved off the Movies page into `components/dashboard/FantasyTools.tsx` on the Fantasy page. Arcade hub drops the duplicate tab row (cards are the menu; tabs stay on game pages).
- News: film-section feeds (Variety film, THR movies) + Deadline/IndieWire filtered by `isMovieStory` (drops TV/music/books/gossip); E! removed; "Celebs" tab became "Reviews". Every story has a picture (feed → og:image → movie art) or is skipped. Trailer rail ("Videos", 12 trailers) now sits right under the lead stories.
- Fix: ratings→profiles embeds must name `profiles!ratings_user_id_fkey` (rating_reactions makes PostgREST see a second path). This had emptied the feed.
- `movies.us_release` (wide/limited/none, migration 20261221500000). `confirmUsReleases()` runs in the catalog sync and from Admin → Movies → "Confirm US releases". Upcoming rails and Coming soon use `US_UPCOMING_FILTER` (wide, or limited with popularity ≥ 3).
- Arcade hub is a grid of neon "cabinets" (GOAT, Monthly, Box Office, Oscars, Greats). Streak card (DailyStreakCard) lives in the Fantasy page "Play today" row only. "How to play" isn't in Fantasy tools.
- Actors & Directors index only counts English-language season movies with a US release (was every credit in the catalog, so Indian/Korean stars topped it).
- Talent index ranks by fantasy points this season (released movies × talent share), then TMDB popularity for people with nothing out yet. Talent picks already score only in the role drafted (loadRosterTalent filters c.role === r.role).
- Talent index: no 200/50 cap (everyone with a scoring credit), podium for the top 3 then a ranked list.
- Fantasy tools trimmed to Projections, Mock draft, Season simulator (same page as the old "Practice season" label; removed from the avatar menu). Actors & Directors + Indie Spotlight live on the Movies page; followed talent shows on your own profile. Nav: /projections and /mock-draft highlight Fantasy.
- All-Time Greats moved to `/greats` (Movies section; `/arcade/greats` redirects). Arcade cabinets are one horizontal snap-scroll row; Oscar Ballot shows "Coming soon" (not a link) until `ballotSeason()` finds nominees.
- **The Lobby** (`/lobby`, nav tab after Fantasy, Popcorn icon): Instagram/Twitter-style feed of rating posts (`services/lobby.service.ts`, `components/lobby/PostCard.tsx`). Tabs Following (you + people you follow, privacy-filtered) / Everyone (public + friends); "Older posts" pages by `before`. `PromoSlot` every 6 posts and in the sidebar: house promos today, the place for ads later. `/feed` and `/people` redirect here.
- Post permalink `/r/[id]` with comments open; all rating notifications link there. Comments now also notify everyone already in the thread (`rating_reply`). Likes notify (deduped); dislikes don't.
- Profile "Diary" tab is now **Posts**: 3-column poster grid with score and like/comment counts, each opening its post (`?tab=diary` still works). Phone tab bar sizes its columns to the number of tabs (6 signed in).
- Fantasy page: no "Fantasy tools" heading; Mock draft and Season simulator are two big buttons. New **Blog** section (`FantasyBlog`): this month's projections, start/sit (`/projections/YYYY-MM#start-sit`) and non-review editorial pieces. Add future fantasy articles to `content/editorial.ts`.
- Fantasy page: "From people you follow" removed (that lives in the Lobby). Mock draft / Season simulator are ticket-stub buttons (gold "Admit one", red "Now showing").
- Guild Settings: "Edit" in Basics only edits name + description (Description row added). Draft type is a Snake/Linear picker in the Draft section (`DraftTypePicker`, also updates a pending draft). Roster size is no longer an editable field anywhere: it comes from bench spots in Roster & lineups. Sticky jump-nav chips at the top.
- `movies.fantasy_points` (migration 20261221600000, applied): FlicksPicks points from the latest stats, set in `refreshMovieStats` and by Admin → Movies → "Recompute FlicksPicks points". Browse default sort = FlicksPicks points. Movies page **Rankings**: Movies (by year, `getTopScorers`/`scoredYears`), Actors, Directors (talent index), and Player ratings as its own tab.
- FlicksPicks 100 shows point totals (Platinum cards + rows). Talent page: big marquee Actors/Directors switch and film-frame headshot cards.
- `loading.tsx` skeletons for Fantasy, Lobby, guild pages, Movies, Talent, Arcade, News and profiles (navigation felt stuck while server data loaded).
- Deleted ~80 non-English catalog movies that nobody rated, rostered, drafted or saved (7 in use remain).
- Mock draft has a season picker: free = last season + upcoming, Premium = any season since 2000 (locked years link to /premium). Premium perks list updated.
- FlicksPicks points now match the game exactly: `storeFantasyPoints` uses the frozen first-4-weeks stats when they exist (movie_window_stats), else the latest. Talent index and talent pages read `movies.fantasy_points` × talent share. `getTalentIndex(year)` ranks any calendar year.
- Movies page Rankings: Movies / Actors / Directors, every year that has scores (year picker on all three); Player ratings tab removed; Actors & Directors and Indie cards removed (Indie is now a green "Sleepers" ticket on the Fantasy page). All-Time Greats is a platinum banner.
- FlicksPicks 100 (`goatScore`) now uses the game's formula: `moviePoints` (gross on today's dollars, critics, audience, bonuses) + Oscar wins at playoff values. No profit (no budgets for classics).
- Admin → Movies → "Load scoring stats for past years": loads box office/reviews + lead credits year by year (newest first, 25 per call) so every year can be ranked. Stops on a data-source error; rerun to continue.
- **Arcade stats** (migration 20261221700000 `arcade_results`): Premium **Monthly Challenge practice** at `/arcade/monthly/practice` (random finished month since 2015, pool scored with real stats, points hidden until "Lock in & reveal"; `bestLineup()` knapsack in utils/challenge gives the best possible lineup; accuracy = your points ÷ best). Daily GOAT Draft results are saved server-side (day's best). Profile "Arcade stats": Monthly Challenge accuracy (real finished months), practice accuracy, GOAT best/avg, Box Office Call accuracy.
- Profit points capped at +45 (`PROFIT_CAP`, 8× the budget), mirroring the −45 floor. Applies to every non-final month; rerun "Recompute FlicksPicks points" after deploy.
- Daily cron also runs `loadPastStats(400, deadline)` after the game job: fills past years' scoring stats newest-first within the free OMDb limit (1,000/day), stops when OMDb says limit reached. Rankings/practice gain older years automatically over time.
- FlicksPicks 100: removed the Women in Film view (and its Hall of Fame tiers). Tyler: no separate lists by gender.
- Movies page: genre tiles and "Browse by year" removed (both live on Browse all). Order: big "Browse all movies" button, top 6 scorers of the latest year, the 6 soonest releases (Browse all → /movies?soon=1), FlicksPicks 100 banner, Rankings.
- **Movie Quiz** (`/arcade/quiz`, `utils/quiz.ts`, `components/arcade/MovieQuiz.tsx`): 10 daily questions (seeded by date, same for everyone) from the all-time list: guess the year, blurred poster, director, star, box office showdown; 15s each; progress saves; score saved to arcade_results `quiz_daily` (migration 20261222000000) → profile "Movie Quiz accuracy". No movie-quote questions (quotes are copyrighted text).
- **Share to the Lobby** after finishing the Daily Quiz, Daily GOAT Draft or a Monthly practice round (`ShareToLobby`, `shareArcade` builds the headline from the saved result, so scores can't be faked). New tables `lobby_posts`, `post_reactions`, `post_comments` (migration 20261222010000). The Lobby feed and `/r/[id]` show these as `ArcadeCard`s; likes/comments go through the same social service (it now works out whether an id is a rating or a post).
- Landing page (signed out): new "More than a fantasy league" grid: Lobby, Arcade, Every movie ranked, FlicksPicks 100, Draft prep, Your profile, plus a Premium line.
- Movies page: Rankings section removed (the top-six row links to `/movies?year=YYYY`, which sorts by points). Browse page no longer shows a movie count. Points are called **FlicksPoints** everywhere on the site.
- Profile Posts grid includes actor/director performance ratings (person headshot + "Performance"/"Director" label); Lobby post cards show the person for performance ratings.
- Wording: FlicksPicks is "the fantasy movie league" (no "fantasy football" anywhere on the site: landing, How to play, help, invites, join page).
- Streak: now counts Daily GOAT Draft or Movie Quiz days, from the account (arcade_results via getPlayedDays, passed to DailyStreakCard on the dashboard) merged with this device's list (localStorage "arcade-days", old "goat-streak" rebuilt). Was device-only before, so it showed 0 on other devices.
- Arcade badges: gold "Top 10%" on a profile Arcade stat tile when the player is in the top 10% (rounded up) of that game among players with enough plays (getArcadeBadges; minimums in MIN_PLAYS: Monthly 3 finished months, Practice 5, GOAT 5 days, Quiz 5 days, Box Office 5 scored calls; minimums not shown on the site).
- Polish pass (Dec 22):
  - Fantasy: the three Play today cards share one style; the bottom rail is "Most anticipated" (Movies page owns "Coming soon to theaters") and shows the year on dates outside this year; replay guilds get a "Replay" badge and no long description; guild descriptions are one line.
  - Guild invite: Text and Email buttons only show when the device has no share sheet.
  - Lobby: removed the second Log button (it's in the top bar).
  - Movies: new "Top actors & directors of {year}" row (4 actors, 2 directors) linking to /talent (the page had no way in after Rankings went); Coming soon skips movies without posters.
  - Movie page: removed the duplicate ratings strip and the duplicate FlicksPicks score card; Fantasy stats now show FlicksPoints (released movies), budget, and IMDb/Letterboxd links.
  - News: removed the placeholder sample review and the "Placeholder guide" line.
  - Profile: GOAT tile no longer repeats the same number as best and average after one day.
- Arcade hub: each cabinet has a hook line, how it works, and its ways to play (Daily vs practice modes) so people know they can keep playing after the daily. Movie Quiz has a Practice mode (/arcade/quiz?mode=practice): random quiz each time, unlimited, not saved, no stats or streak.
- Profile Arcade stats: practice accuracy removed (and no badge for practice); Daily GOAT Draft tile shows the average score plus the daily streak (StreakText, worked out in the viewer's time zone).
- Lobby Arcade posts have pictures (arcade-cards.service → ArcadePost.visual, rendered in ArcadeCard): GOAT Draft = wall of the 10 drafted posters/headshots with slot labels and score (team saved in arcade_results.picks with the day's best score; older drafts fall back to the plain card); Movie Quiz = film strip of the 10 questions with blurred art (no spoilers), green/red per answer, score and "Beat X% of players"; Monthly practice = lineup posters/headshots. Each card links to play.
- Draft rooms, ESPN-style (real DraftRoom and MockDraft): tabs Draft room / Players / Rosters / Draft board (mock: Players or Results / Rosters / Draft board). Rosters = MonthRoster: any team's picks laid out by season month (Apr–Dec), coverage strip, "Still need" months, outside-season picks. Board cells are color-coded by release month (utils/month-colors.ts, MonthLegend), like position colors. Mock draft also has an "On the clock" bar with the next picks, a month-coverage strip in the sidebar and recent picks.
- Monthly Challenge page: the practice link is now a big "Practice any past month" banner under the header.
- GOAT Draft: each option card has three labeled pick buttons (Movie → slot, ★ star name → STAR, 🎬 director → DIRECTOR; greyed when that slot is full) and a "Every movie = 3 ways to pick" key above the options.
- Drafting talent any time: mock drafts now include actors and directors (projected from pool movies with the game's talent shares; 3 of each per team, like a guild) with All / Movies / Actors / Directors filters showing spots left; bots fill kinds in proportion to their open spots. Guild draft Players view got the same filter (the Draft room pool already had it). Rosters show Actors and Directors spots (filled and open); board colors actors blue and directors purple.
- Mock draft settings: teams, your pick, snake/linear, bench movies (0–6), actors and directors (Off–5). Seasons already under way (season < upcoming) show honest preseason projections (preseason.service: ridge regression on budget, sequel, release window and genres, fit on every OTHER season, so no hindsight) and grade on actual FlicksPoints, with projected vs scored per pick, best steal / biggest bust and final standings. Guild draft grades now use real scores for released movies, projections for the rest.
- Landing + header (signed out): "Create a free account" and "Sign in" buttons (/login?mode=signup shows "Create your account"; login page links between the two). Google is the only sign-in, so both go through Google.
- Fantasy page, less reading: guild tiles with your roster's posters fanned behind name, rank and record (GuildTile); Blog → picture cards with titles only (backdrops of big upcoming movies); Play today → neon NeonTiles (GOAT with streak, Monthly, Box Office), one short line each; shorter ticket lines; no eyebrow or rail subtitle.
- Movie pages load missing stats on first view (withStats in movies/[id]/page.tsx → refreshMovieStats, 7s cap; also retries a stats row that came back empty more than a day ago). Released movies with a missing number say "Not on file" instead of "After release".
- Soundtrack & score ratings: ratings.role "soundtrack" (no person, kept out of movie averages); movie page has a row to rate it with album art and a 30-second Apple Music preview (soundtrack.service: iTunes Search API, cached in movie_soundtracks, misses rechecked after 30 days); Lobby/profile posts show the album and a tap-to-play preview (SoundtrackPlayer). Migration 20261222100000_soundtrack.sql.
- Recast: "Recast it" on movie pages (RecastButton): swap any of the top 8 billed actors via TMDB people search, add a caption, post to the Lobby as lobby_posts game "recast" with data {movie, swaps}; RecastCard shows each role old → new. Captions: every post can carry one; the poster can add/edit it in the feed (Caption; ratings use review, Lobby posts use lobby_posts.caption); Arcade shares take an optional caption. Migration 20261222110000_recasts_captions.sql (feed reads caption/data in a separate query so it works before the migration).
- Clips: "Make a clip" on movie pages (ClipMaker): pick one of the movie's official YouTube videos (TMDB videos), set start + length (3–15s) with the YouTube IFrame API, add a royalty-free Jamendo song (search; CC, no-derivatives tracks excluded) or keep the clip sound, caption, post as lobby_posts game "clip" with data {video, start, end, track}. Feed plays YouTube muted between start/end on loop with the song (ClipPlayer), credits the song with a link to its license. Needs env JAMENDO_CLIENT_ID (devportal.jamendo.com) and migration 20261222120000_clips.sql.
- Post or not: ratings.in_feed (existing true, new false). After rating (big bar or performance/soundtrack sliders) a "Share it in the Lobby?" prompt (PostPrompt) takes a caption and posts (setRatingPosted bumps updated_at) or "Just save it". Lobby feed, friends feed and profile Posts grid only show posted ratings.
- Music: profiles.autoplay_music (default on) and profiles.theme_movie_id. Movie pages autoplay the soundtrack preview, profiles autoplay the owner's theme (ThemeMusic floating player; browsers may wait for a tap). Profile → Music: autoplay toggle and theme picker (from rated movies). Migration 20261222130000_post_choice_music_settings.sql.
- Top Four on profiles: No. 1 crowned and set apart above #2–#4.

## 2026-12-22 — Passwords, real account delete, Studio, one-sound-at-a-time, profile themes
- Sign in with email or username + password (login page PasswordForms), sign up, forgot/reset password (/reset-password). Google stays.
- Profile → Account: set a username; Delete account (type DELETE) transfers or deletes owned guilds, clears non-cascading rows, deletes the auth user, signs out, lands on /?deleted=1.
- /studio: splice official YouTube clips (mark in/out), per-clip speed 0.25–2x, Jamendo music by vibe with Web Audio effects (slowed + reverb, sped up, bass, dreamy), voiceover recorded (MediaRecorder) or uploaded to the studio-audio bucket. Posts as lobby_posts game 'edit'; EditPlayer in the feed.
- components/media/bus.ts: only one sound plays at a time; players pause when scrolled off screen.
- Profile theme: search any movie in Profile → Music; defaults to your Top Four No. 1. Player always shows; autoplay setting only decides whether it starts on its own (starts on first tap if the browser blocks it).
- Copy cleanup: removed "Danger Zone", "Dominate", "battle", "bragging rights".
- Migration 20261222140000_accounts_studio.sql (username, 'edit' game, studio-audio bucket).

## 2026-12-22 — "For you" recommendations
- services/recommend.service.ts: seeds = movies rated 7+ and Top Four (top 8 by weight); TMDB /recommendations per seed, aggregated with rank decay; boosted by genre lean (ratings vs your average, Top Four, profile favorite_genre) and TMDB vote average. English only, 50+ votes, excludes rated movies. Each pick carries "Because you liked X".
- components/movie/ForYou.tsx on /top (Movies hub), signed-in only; empty state nudges rating.
- /movies/tmdb/[tmdbId]: imports a TMDB movie into the catalog on first open and redirects to /movies/[id].

## 2026-12-23 — Fresh daily categories, quiz variety, Audius music, Studio button, no scrollbars
- GOAT Draft: slots now come from a layout. Daily = dailyLayout(day) (7 categories from genre/era/prestige/money/studio/fun groups + FLEX, STAR, DIRECTOR; ≤2 shared with yesterday). Versus/bot = randomLayout. Roster keys carry the layout (slotsOf/slotOf); old saved drafts and results with legacy keys still work. bestSlot fills the rarest matching category first. 88 "drafting from" pools (decade+genre, themes like Best Picture winners, sleepers, snubs). Pools don't repeat within a game.
- Movie Quiz: 13 question types; from 2026-12-24 each day uses 7 of them (older days unchanged).
- GOAT rosters: fixed row height, titles truncate with … (min-w-0 on grid columns).
- Music: Audius (api.audius.co, app_name=FlicksPicks, Open Music License: credit artist + link) first, Jamendo after. utils/music-source.ts has TRACK_URL/sourceLabel. Engine falls back to a plain <audio> (rate with pitch unlocked) if a stream blocks Web Audio.
- Studio button in the header (and in the account menu). Scrollbars hidden site-wide (globals.css).
- GOAT pool grew from 234 to 474 movies (hand-entered, approximate numbers). Auto categories: every director/star with 4+ movies (person group) and genre-decade combos with 8+ (combo group) become slots, so adding movies adds categories. Weekly spotlight (weeklySpotlight) is in every Daily that week. 137 pools.
- Audius: remixes and edits of popular songs are kept in (Tyler's call, Dec 23).
- Studio scene search: after picking a movie, "Find a scene" (plus chips: Final scene, Opening…) searches YouTube (lib/youtube searchScenes, embeddable only, official channels first, cached a day). createEdit accepts searched clips after embeddableIds() confirms they're public + embeddable. Needs YOUTUBE_API_KEY in Vercel; each search costs 100 of the 10,000 daily quota units.
- Studio trimming: TrimBar (drag start/end handles, drag the window to slide it, tap to seek, arrow keys nudge) replaces Mark in/out; Preview clip plays just the window.
- Studio drafts: autosaved to this device (components/studio/drafts.ts: localStorage list + IndexedDB voiceovers), saved 0.5s after changes and on pagehide/visibilitychange. Drafts bar: open, delete, + New edit; posting deletes the draft. Edits and voiceovers can now run 3 minutes (MAX 180, MAX_EDIT_SECONDS 180), and the trim handles allow up to 3 minutes per clip.
- Studio editor rebuilt (CapCut-style): EditEngine now uses two YouTube players (A/B) that take turns — the hidden one loads the next clip and holds on its first frame, then they crossfade at the cut. Own clock (performance.now) drives progress/music/voice; holds while YouTube buffers; drift correction; play/pause/seek(t)/update(data). Stage shows our covers (thumbnail + spinner while loading, scrim + play when paused) and click toggles play. EditorTimeline: blocks sized by duration with thumbnails, ruler, draggable playhead, music/voice lanes, drag-to-reorder, zoom; selected-clip bar with speed, Split at playhead, move, delete. Space = play/pause.
- Music search: Audius moods/genres. Words like romance/sad/hype/chill/epic/dark/happy map to Audius mood tags (search with mood + sort_method=popular); genre words (r&b, trap, lo-fi, pop…) add trending-in-genre. Song/artist name matches rank first. New vibe chips: Romance, Hype, Emotional, Cinematic, Happy, R&B.
- Soundtrack songs: getSoundtrackSongs(movieId) lists the album's songs with Apple previews (first = main). SongList component: browse ("All songs" on movie pages) or pick. Soundtrack rating posts pick the song that plays (ratings.track jsonb); profile theme picks a song (profiles.theme_track jsonb), set from Profile → Music. Migration 20261223100000_soundtrack_tracks.sql. Lobby reads ratings.track in a separate query.
- Inflation: utils/inflation.ts (CPI-U table). Movies released 2+ years ago are scored (stored movies.fantasy_points via storeFantasyPoints) and shown in today's dollars (MovieFantasyStats shows 'X today (Y in year)'). Current/last season stay nominal so league scores match. Admin → Recompute FlicksPoints applies it to existing movies.
- Search assistant: services/assistant.service.ts + /api/assist. Built-in (free, no key): page navigation, "best/top [genre] movies of [year]", upcoming, single-movie facts (director, cast, box office incl. today's dollars, scores, FlicksPoints), rules via help search, people. Optional free AI: GROQ_API_KEY (Groq free plan; GROQ_MODEL default openai/gpt-oss-120b) with tools search/top_movies/upcoming_movies/movie_facts/rules; on error or 429 it falls back to built-in. GlobalSearch shows an "Answer" card above results for questions/requests; Enter opens the answer's first link.
- Assistant fixes: explicit 'go to' first, plain page names last (so 'upcoming comedies'/'movies with X' answer instead of navigating); exact-title preference for movie facts; free 'movies like X' via TMDB recommendations.
- YouTube overlay workaround: YouTube shows its title/pause icon for the first ~3s of playback. EditEngine now pre-rolls: the next clip is warmed (loaded, paused) and starts rolling out of sight PREROLL (3.2s) before its cut, from start - remaining, so at the cut it's already clean (no seek). Play/resume/seek start with our cover (thumbnail + spinner) while the clip rolls ~3s to the target frame, then reveal + start clock/music. Paused = clip thumbnail + our play button. ClipPlayer (Lobby clips) does the same: starts 3s early under the cover, resume rolls back 3s.
- Studio uploads: 'Your video' tab (UploadPicker) uploads to storage bucket studio-video (50 MB, own folder) on first add, trims with TrimBar, grabs a JPEG frame as the clip thumb. Segments have kind 'upload' + url + thumb; createEdit checks the url is in the user's studio-video folder. EditEngine plays uploads in two <video> slots (vslots) alongside the YouTube slots, warming the next clip of either kind. Migration 20261223110000_studio_video.sql.

## 2026-12-23 — Watched list + search clear button
- New `watched` table (migration 20261223120000_watched.sql; public read, server writes). `setWatched` also removes the movie from the watchlist.
- Movie page: "Mark watched" / "Watched" next to the watchlist button (WatchlistButton now holds both; rated movies show Watched, locked on). Watchlist button hides once watched.
- "For you": each poster has a "Seen it" chip (ForYouList.tsx) that marks it watched and hides it; recommend.service skips watched movies along with rated ones.
- Profile: new "Watched" tab = marked-watched + rated movies, newest first.
- Search: the dialog X now clears the query and keeps the box open (closes only when already empty). DialogContent got a `hideClose` prop.

## 2026-12-23 — Notifications fixed
- Bug: no notification had ever been saved (0 rows despite follows/likes). notify() upserted with onConflict "user_id,dedupe_key", but that unique index is partial (WHERE dedupe_key IS NOT NULL), so Postgres rejected every keyed insert and the error was swallowed. Now it looks up existing keys, inserts the rest, and logs real errors.
- Bell polls the unread count every 30s (and when the tab comes back) via unreadAction.
- Like/comment notifications on Lobby posts now say clip / edit / recast / Arcade post.

## 2026-12-23 — GOAT Draft rosters back to genres
- Tyler: roster spots shouldn't be "FOXX" / "REINER" / decades. randomLayout/dailyLayout now give 6 genre spots (from Action, Comedy, Drama, Horror, Sci-Fi, Family, Laughs, Thrills) + FLEX ×2 + STAR + DIRECTOR. Variety comes from the spins (POOLS). CATEGORY_GROUPS stay only so old saved results still label correctly. Menu copy updated; spotlight text removed.

## 2026-12-23 — GOAT Draft: accuracy + trickier spins
- Accuracy %: each pick records bestOption(pool) (the most points any single pick from that spin could add). Accuracy = your total ÷ sum of those. Shown on results (Daily, Versus, vs Bot) and in the copied share text. Saved with the draft.
- Spins lean niche: pools are weighted (prestige lists ×0.3, big-name star/director pools ×0.35, lesser-known star/director pools ×1.2). About 2 spins in 3 are "deep cuts" with at most one heavyweight (top-20% movie or a top-15% star/director). Choices per spin cut from 8 to 6.

## 2026-12-23 — Studio/Lobby clips: longer, slow-motion lead-in; For you refresh
- Tyler still saw YouTube's pause icon/title. Two causes: the 3.2s pre-roll was too short, and clips starting near 0:00 got no pre-roll at all (can't back up before 0). Now PREROLL = 5s, and `leadIn()` plays the lead-in at 0.25x when there isn't room, so the overlay always has 5s out of sight to fade. If even that lands past the start, the clip shows up to ~1.25s late, and the engine keeps that per-clip `shift` instead of seeking back (a seek brings the overlay back). startFresh waits for 5s of actual playback plus the target frame.
- ClipPlayer (Lobby clips) uses the same rollTo(): 5s lead, slow-mo near 0:00, and the loop rolls under the cover instead of a visible seek.
- For you: loads 48 picks, shows 12 at a time; "New picks" button cycles to the next batch.

## 2026-12-23 — Live 1v1 Arcade challenges (Premium)
- Games: Quiz Duel and GOAT Draft head-to-head. Who: Premium players you follow (rematches skip the follow check). Entry: "Challenge a friend, live 1v1" on /arcade/quiz?mode=practice and /arcade/goat (ChallengeButton loads eligibility lazily so those pages stay static).
- Table `arcade_matches` (migration 20261223130000): status pending → active → done (or declined/cancelled/expired; pending expires after 1h on read). `state` jsonb + `version`; every write goes through duel.service `mutate()` (read, change, update WHERE version = v, retry). RLS: players can select their own match; table is in the supabase_realtime publication.
- Flow: createMatch → notification "X challenged you…" → /arcade/duel/[id] (DuelRoom). Guest accepts → host notified. Both open the page → markReady; when both ready the game starts 3.5s later (server clock).
- Live sync: useDuel subscribes to postgres_changes on the row and polls every 2.5s as a backup; it keeps a server clock offset so timers match.
- Quiz Duel: buildQuiz(`duel-${seed}`) on both screens. Answer = 100 + up to 50 for speed (server time decides ms). A question closes when both answer, or anyone calls quizTimeout after 15.4s. 3s reveal (both picks) between questions.
- GOAT: GoatDraft got `online` mode. The player on the clock picks/re-spins locally and sends the whole draft (goatMove, version checked, shape checked). If someone goes quiet past 25s + 8s grace, the other screen auto-picks for them. Server totals the rosters at the end.
- Results: winner, scores, Rematch (new match, notification).

## 2026-12-23 — Movies missing IMDb/fantasy stats/music
- Cause 1: search, actor/director pages and All-Time Greats link movies that aren't in the catalog to /film/[tmdbId], a lighter TMDB-only page with no stats, FlicksPoints or soundtrack. Now /film adds English-language movies to the catalog on first open and redirects to /movies/[id] (full page, which lazily loads stats + soundtrack). Non-English titles keep the light page.
- Cause 2: only ~1,100 of ~27,300 released catalog movies had stats; the nightly backfill went year by year (newest first), grinding through obscure 2026 titles before popular older ones. loadPastStats now spends ~70% of its run on the most popular released movies of any year (loadPopularStats), then continues the year loop. Daily cap 400 → 600 (OMDb free tier is 1,000/day; page visits use the rest).
- OMDb "Request limit reached" / bad key now throws instead of saving an empty stats row (which hid the movie from retries for 24h).

## 2026-12-23 — Profile header shows @username
- Profile pages lead with @username (when set) and show the display name underneath. getPublicProfile returns `username`. arcade_matches table created in Supabase (Tyler approved).

## 2026-12-23 — Name optional; profile soundtrack playlists; song lists fixed
- Name is optional. Left blank, display_name is set to the username (so feeds etc. still show something), and the profile hides the name line when it equals the username. setUsername keeps such a display_name in step when the username changes. /profile reordered: header, @username, Edit Profile, Music, Top Four, Privacy, account.
- Root bug behind "Apple Music doesn't have the individual songs": album links are music.apple.com/…/album/name/123?uo=4, but getSoundtrackSongs only matched "/id123". Fixed, so every movie with a soundtrack now lists its songs. Album search also skips sequel albums (Bad Santa → "Bad Santa 2").
- Profile soundtrack = a playlist (profiles.theme_track now holds an array; old single-song value still reads). Up to 12 songs from any movies, saved via themeSongsAction (server re-checks Apple previews and labels with movie title/art). Settings: list with play/reorder/remove, "Add songs" → search a movie → +/✓ per song. Empty → No. 1's main song (or the old theme movie).
- Movie pages: "All songs" list has a + on each song (signed in) to add/remove it from your profile soundtrack (toggleThemeSongAction).
- ThemeMusic plays a list in order (repeat), with a next button; single songs still loop.
- Removed themeAction/themeTrackAction/setThemeMovie/setThemeTrack.

## 2026-12-23 — Member search, Start screens
- Search members by name or @username: global search has a "People on FlicksPicks" group (search.service findUsers), Lobby "Find people" and guild invite search match usernames too (utils/user-search.ts builds a safe PostgREST .or filter; leading @ is ignored). Lobby list shows @username with the name under it.
- Timed Arcade games wait for a Start button: Movie Quiz (daily + practice; "Continue" when resuming) and GOAT Draft (every mode; live 1v1 keeps its own countdown).
- Admin: will_rahe3 set to admin + co-founder + premium (guild_limit 100). Grant already had all three.

## 2026-12-23 — Music keeps playing on scroll; trailer stops it
- Song previews (SoundtrackPlayer) no longer pause when scrolled off screen on movie pages, profiles and settings; only Lobby feed posts keep that (`pauseOffscreen`). Starting another song still stops the current one (claimSound / play events).
- Clicking into a movie trailer (focus moves into its iframe) calls stopAllSound(), which stops the page soundtrack and any preview. MovieTrailer is now a client component.

## 2026-12-23 — Trim clips already in the edit
- Selected-clip bar has a Trim button that opens a TrimBar for that clip (drag start/end; tapping seeks the preview to that spot in the edit). Segments now remember the source length (`dur`, Studio-only; createEdit drops it) so the bar spans the whole video; older clips without it get end + 60s.

## 2026-12-23 — One sound at a time everywhere; clip volume; pick the song part
- media/bus: every <audio>/<video> that starts playing claims the speaker automatically (document "play" listener), and clicking into a video iframe (trailer, YouTube) claims it too (window blur → paused later via YouTube postMessage pauseVideo; trailer embeds now have enablejsapi=1). Players inside a `data-sound-group` (an edit's own video/YouTube slots, the Studio clip picker) don't stop each other. Studio edit play, clip-picker preview and "Hear it with effects" call claimSound. Song previews no longer pause when scrolled off (except Lobby posts).
- Clip sound now defaults to 100% (was 0%, so it couldn't go lower). Volume changes apply live (engine.update fast path → applyVolumes) instead of restarting playback.
- Music: "Part of the song" TrimBar picks where the song starts (window = edit length × song speed). Saved as music.start; engine and feed playback start the song there; preview plays from there.

## 2026-12-23 — Seamless splits; clip effects
- Splits: engine.continues(i) = next clip is the same video picking up where this one ends (|start − end| < 0.35s). At that boundary playback just carries on in the same player (index advances, speed changes via setPlaybackRate, shift carried). warmNext/pre-roll skip the run and prepare the next real cut (runEnd). No reload, no cover, no YouTube overlay.
- Clip effects (segment.fx, cleaned server-side by cleanFx): fade in/out (0.5/1/2s, black layer), flash in (white layer), looks (CSS filters: B&W, Vintage, Vivid, Dramatic, Cool, Warm, Dreamy) and slow zoom in/out (scale on the active wrap). paintFx() runs every tick and on reveal. Effect and volume changes apply live (update() fast path compares cuts only). UI: "Effects" button in the selected-clip bar → ClipEffects panel.

## 2026-12-23 — Studio: undo, join, layers, saved library, popular, zoomed trim
- Undo/Redo (buttons above the timeline, ⌘Z / ⇧⌘Z): snapshots of segments, song, song effects and sound layers (debounced 350ms, last 60).
- Join: unsplits a clip with the neighbor it was split from (same key, contiguous). Duplicate clip. Bookmark saves a clip for other edits.
- Trim after adding (ClipTrimmer) starts zoomed in on the clip (±20% padding, min 1s); dragging near an edge widens the view; "Whole video" / "Zoom to clip" toggle. TrimBar got a `view` prop.
- Music panel: clear "In your edit" song card (Change / Remove); TrackBrowser rows have a big "+ Add to edit" button and a bookmark; chips start with 🔥 Trending (FlicksPicks members' most-used songs first, then Audius trending) and Saved.
- Sound layers (EditData.layers, up to 4, cleaned server-side): extra songs/sounds placed at the playhead with start nudges, length, from-song offset and volume; engine.syncLayers plays them as plain audio in sync; shown on their own timeline lane. Tap the song or a layer on the timeline to jump to its settings.
- Clip text (fx.text): words on screen over a clip.
- Add clips tabs: Movies / Popular / Saved / Your video. Popular = clips used in 2+ FlicksPicks edits (last 60 days) + most-watched Movieclips uploads from the last 45 days (one YouTube search a day, cached). Saved = studio_saved table (migration 20261223140000; kind clip|sound, data jsonb).
- Popular clips (fix): the Movieclips most-viewed search returned TV (Weeds) and racy clips. Now "trending" = TMDB's trending movies this week (English, non-adult): each movie's official Clip videos (or trailer). No YouTube quota. getTrendingMovies added to lib/tmdb.

## 2026-12-23 — Scrubbing shows the real frame
- engine.preview(): when paused and the playhead moves (seek), the clip under it plays silently at 0.25x under our cover until YouTube's overlay has faded (PREROLL), then the cover lifts and it holds on the playhead's frame (seekTo while playing doesn't bring the overlay back). Uploads just seek their <video>. on.preview reports off/loading/on; Studio shows "Loading this frame…" then a small "Paused · 0:12" tag. Preview stops on play (startFresh) or after 20s idle.

## 2026-12-23 — Cuts rebuilt: next clips are always already playing
- Tyler: first clip clean, later cuts showed YouTube's pause icon/title and a buffer. Cause: the next clip was loaded, then PAUSED ("warm"), then resumed only a few seconds before the cut; resuming from pause brings the overlay back, and short clips gave it no time to fade.
- Now: 3 YouTube players. prepare() keeps the next two real cuts (after splits) playing silently in slow motion (0.25x) out of sight from the moment the current clip starts, each positioned (rollPos) so it reaches its start frame exactly at its cut; syncRolling() keeps them playing and on schedule (seek while playing, never pause). At the cut, reveal() just switches speed to the clip's own and unmutes: already buffered, overlay long gone. warm()/roll() removed. startFresh (play/seek) still uses the 5s covered lead-in for the very first clip.
- Live test after that push: the cut still showed the overlay. Cause: syncRolling's corrective seeks (a clip starting at 0:00 kept getting seeked back to 0), and a seek brings the overlay back. Now each waiting clip starts rolling only rollLead() before its cut (PREROLL+1s up to 12s, as much as its start allows at 0.25x), so it plays straight through with no seeks; drift is fixed only when it's off by 1.5s+ and there's still 6s+ to go. At the cut it's shown as-is (shift −1.2…+3s kept) instead of seeking.
- Live test of that (logging each player's state): cut 2 was clean, cut 1 still showed the overlay for about a second, because clip 2 only started rolling when clip 1 appeared (about 3s of lead for a 4s clip). Now startFresh starts the next clips rolling during its own 5s covered lead-in (prepare(k) / syncRolling inside the wait), so the first cut gets 5s + clip 1's length. A cut also proceeds when the next player is briefly buffering (the clock holds) instead of falling back to a covered restart.

## 2026-12-23 — Actors & Directors: career stat rankings
- /talent has "This season | Career stats". Career stats (talent-stats.service, cached 1h): across every English movie with stats, per person (actors billed top 3, directors): avg IMDb, avg RT, avg Metacritic, total and per-movie US box office in today's dollars, avg FlicksPoints, movie count. Averages need 3+ movies with that score. Sort chips or click a column header (?view=stats&sort=imdb|rt|meta|boxoffice|avgbox|points|movies). Top 100.
- The nightly popular-movie stats backfill now also saves cast/director credits so those movies count toward the rankings.

## 2026-12-23 — Phone notifications (Web Push)
- Installable app: src/app/manifest.ts (standalone, black, /icons from the logo), appleWebApp + apple-touch-icon in layout. public/sw.js shows pushes, sets the Home Screen badge, and opens the notification's link on tap.
- push_subscriptions table (one row per device) + profiles.push_prefs (migration 20261223150000). push.service: save/remove subscription, prefs, sendPush() via web-push with VAPID (env NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, optional VAPID_SUBJECT); dead devices (404/410) are removed. notify() now also calls sendPush for every new notification (skips kinds the person switched off: social / challenges / guild / movies via utils/push.pushCategory).
- Settings: PushSettings card on /profile (#notifications): Turn on/off for this device (sends a test notification), per-kind switches; iPhone outside the Home Screen app sees Add to Home Screen steps. Bell dropdown links to it. sw.js and the manifest skip the auth proxy.

## 2026-12-24 — Actors & Directors hub, whole-career stats, Studio quick start + pick/let go
- Career stats now use each person's whole TMDB filmography: `talent-career.service.ts` (importCareers → movies + movie_credits for notable English movies they led (top-3 billed) or directed, ≥300 TMDB votes, no docs/TV movies; loadCareerStats → OMDb stats person by person). Needs migration `20261224120000_talent_careers.sql` (people.career_checked_at, career_movies). Rankings include a person once ≥80% of their career movies have stats (`talent-stats.service.ts`, cache key v2).
- Daily cron: importAllCareers (TMDB, ~150s cap), then career stats (70% of OMDB_DAILY_BUDGET, default 600), then popular/past stats. Admin → Movies has "Load actor & director careers".
- `/talent` is now a hub like Movies (big "Browse all actors & directors" button + season and career rows). `/talent/browse` = grid with Actors/Directors switch, name search, "Ranked by" select (season FlicksPoints or a career stat), paging.
- Studio: the paused preview rolls the clip in slow motion from 2s before the playhead frame to 2s after, looping (cover up for 5s after each jump back; "hold" state shows the still). Pausing and the first tap on the page start it (browsers block video before a tap). Warm for 3 min and the edit warms up on load, so Play starts from it (startWarm) instead of a fresh 5s lead-in. Timeline: tap a clip/song/sound layer to pick it (others dim), tap again or an empty spot to let go.

## 2026-12-24 (later) — Studio instant start, music ready, Movies sorts
- Tested live: seeking a YouTube player while it's PLAYING doesn't bring the overlay back (starting/resuming does). Paused preview now holds on the playhead frame by seeking; warm start seeks the warm player to the frame and reveals at once (startWarm keeps its own "since" clock). Before any tap the warm player runs muted (browsers allow muted autoplay); reveal unmutes.
- Songs are decoded (or buffered as a plain <audio> when CORS blocks decoding) as soon as the edit loads (warmTrack), so music starts with the video on the first play.
- Movie browser: sort by IMDb, Rotten Tomatoes, Metacritic, US box office (browseByStat queries movie_stats with movies!inner); cards show the value.
- scoredYears orders newest first (row cap was dropping 2026). Movies page has a "Browse all actors & directors" button.
- Profile Posts grid (/u/[id]) now mixes in the person's Lobby posts (clips, Studio edits, recasts, Arcade results) via getProfileLobbyPosts, newest first; tiles link to /r/[id].
- Delete your own posts: `actions/posts.ts` deletePostAction (rating → in_feed=false, rating kept; lobby post → row deleted). `components/lobby/DeletePost.tsx` (trash → confirm) on PostCard/ArcadeCard headers (post page sends you to /lobby after) and on your profile's Posts tiles.
- Studio warm start v3 (tested findings: muted autoplay keeps YouTube's controls up; frequent hold-seeks keep them up too). Now two warm players (slots 0/1) roll the playhead clip at 0.25x from PREROLL*0.25s before the frame to WARM_AFTER (1s) past it, half a cycle apart; a jump back restarts that player's 5s overlay clock. warmClean(k) = rolled ≥5s since (re)start and on the frame. Play reveals a clean one with no seek (shift ≤ ~1s). No warm-up before the first tap on the page.
- Studio music: "Remixes of hits" (Apple's public most-played chart → matching remixes/edits on Audius, `hitRemixes` in clip.service, cached 6h, warmed by the daily cron) and "Edit classics" (curated songs → remixes). The default song list leads with hit remixes. Rows show "Remix of <song> · by <producer>" (ClipTrack.of).
- Studio keys: S split (picked clip or the one under the playhead), D duplicate, Delete, ←/→ nudge (Shift = 1s), Home, Esc. Preconnects to YouTube/Audius on load.
- Studio round 2: beat detection (`components/studio/beats.ts`, decoded song → BPM + grid), beat ticks on the music lane, "Cut to the beat" snaps every clip end to the nearest beat. Clip picker keeps one YouTube player and cues new videos (no rebuild), prefetches a movie's videos on hover and Popular clips after load. Song list shows "Finding songs…" while loading.
- Arcade: `components/arcade/ScoringGuide.tsx` — a clear "How X is scored" card (rules + "How to do well") on Quiz, GOAT Draft, Monthly (month + practice), Box Office Call and Oscar Ballot pages. FlicksPoints explained by category (no formula).
- GOAT Draft variety: all-time pool 474 → 918 movies (approximate hand-entered numbers, like the rest), spins 150ish → 419 (single years, studio-by-decade, title letters, genre mash-ups, era/genre/hidden-gem/crowd-pleaser cuts, fan-vs-critic themes…). Practice games remember the last 150 spins and 600 movies shown (localStorage fp-goat-seen-v1, setSpinMemory) and steer away from them; Daily and live duels don't.
- Studio: "Start at the drop" (findDrop: loudest stretch that jumps above what came before, snapped to the beat) and "Auto edit" (chops the videos in your edit into 2-beat cuts spread through each video, song from the drop).
- Swipe down to refresh on every page (`components/layout/PullToRefresh.tsx`, mounted in the root layout): touch only, from the top, router.refresh() + invalidate React Query + "fp:refresh" event; html/body overscroll-behavior-y: none so it replaces the browser's. data-no-pull opts an element out.
- Tested live: a seek on a playing YouTube player brings its overlay (spinner/"More videos") back for ~3–4s — so cuts must each come from a player that rolled in out of sight. Auto edit now makes cuts of whole bars, at least ~3.2s, so the 3-slot engine can keep up (1s cuts showed loading screens).
- Studio engine: 6 hidden YouTube players on desktop (4 on touch devices; first 3 at once, the rest after they're ready). prepare() rolls every upcoming cut within its lead window (not just the next two), so quick cuts each get their own warmed player. While paused, the next clips are preloaded into spare players (prebuffer) and prepare() prefers a player that already has that video — no buffering at cuts.
- Suggestions pop-up (`components/layout/Nudges.tsx` + services/nudges.service.ts): one tip at most every 4 hours (rate a movie, join a guild, phone notifications, top 4, photo, follow people, profile soundtrack, first edit, today's quiz/GOAT). Not now = snooze 3 days; "Turn off suggestions" (localStorage fp-nudges-off), switch back on in /profile. Profile anchors: #edit-profile, #music, #top-movies, #notifications.
- Career rankings: a person is ranked once half their movies (and at least 4) have stats (was 80%); cards show "X of Y movies" while filling in. Career stats get 85% of the daily OMDb budget.
- Templates (/make): tier list (S A B C D F), Top 10, Overrated vs underrated, Movie starter pack, Seen it / Want to see it (`utils/templates.ts`). TemplateEditor: pick template, title ideas, tap a row then search movies in (catalog search), tap a poster to move rows/positions or remove, live preview, draft on device, post → lobby_posts game "list" with data (server re-reads movie details). Needs migration `20261225120000_list_posts.sql` (adds 'list' to lobby_posts_game_check). ListView renders it in the Lobby/post page; profile tiles use the first poster. Lobby header has a "Tier list" button.
- List of the week: 52 prompts in utils/templates.ts (WEEKLY, rotates each Monday UTC). `WeeklyPrompt` banner on the Lobby and /make shows it with how many takes so far; "Make yours" opens /make with the template and title filled. It's also a suggestion in the pop-up until you post it.
- Studio instant start (startStill/checkStill): pressing Play when no warm player is ready no longer waits under a cover. The clock and music start at once over the clip's picture (YouTube thumbnail, slow zoom, `stillEl`), while a player rolls out of sight timed to land on the right frame as its overlay fades (~5s), then the video takes over in place. A cut whose clip isn't ready also continues on its picture instead of stopping.
- Finding templates: header "Create" menu (components/layout/CreateMenu.tsx: list of the week, tier list, top 10, overrated/underrated, starter pack, seen/want, Studio edit) replaces the Studio button; Lobby has a "Post a …" bar; profile Lists tab shows your tier lists/top 10s with delete, + Tier list / + Top 10 / + Saved list buttons, and saved lists get a delete button.

## 2026-12-25 — Live Arcade matches for up to 4 players
- Quiz Duel and GOAT Draft online play now support 2–4 players. Host picks up to 3 Premium people they follow (`ChallengeButton` multi-select) → `createMatch(hostId, inviteIds[], game)` → each invitee gets a notification → lobby on `/arcade/duel/[id]` shows In / Invited / Passed → host presses Start (`startMatch`, needs ≥2 in). Anyone not joined by then sits out.
- Schema: migration `20261226120000_group_matches.sql` adds `player_ids uuid[]` (seats, host first), `invited_ids`, `declined_ids`, `scores numeric[]`; `guest_id` nullable; RLS select covers anyone in or invited. `readRow` maps old 1v1 rows (no player_ids) to seats.
- State arrays (`ready`, `answers`, `rosters`, `rerolls`, `best`) are per seat; GOAT turn rotates `(turn + 1) % n`. Finish writes `scores`, plus host/guest_score for seats 0/1; `winner_id` null on a tie at the top.
- Non-hosts can Leave a lobby; only the host calls off a match in progress. Rematch invites everyone from the last match.

## 2026-12-25 — Studio multi-select + big effects pack, full screen, guild cards
- Studio multi-select: `selected` stays the anchor; `extra` holds other picks; `picked` = sorted union. Shift/⌘/Ctrl-click or the Select button (multiMode) toggles; ⌘A / All picks every clip. Batch bar: speed, Effects (changes only the keys you touch on every picked clip via `fxToPicked`), Clear effects, Shuffle, Duplicate, Save, move left/right together, Delete. D and Delete keys act on all picks.
- Effects (`ClipFx` in studio.service, names in `utils/studio-fx.ts`, drawn per frame in engine `paintFx`/`paintWords`): 22 looks; Adjust (brightness/contrast/saturation/warmth/blur, mirror); Motion (zoom in/out, punch, pulse, pulse on the beat, pans, shake, drift, tilt, plus strobe/glitch all through); In & out transitions (zoom, whip, blur, slides, spin, shake, glitch, pop) over 0.45s; overlays (cinema bars, vignette, grain, VHS, glow, light leak, white frame); text styles/positions/colors; 12 one-tap Styles + Surprise me; "Apply to every clip". `EditData.beat {period, at}` (edit clock) comes from the beat grid for the beat pulse and is kept by the server check.
- Full screen: `components/media/fullscreen.tsx` (`useFullscreen` + `FullscreenButton`): real Fullscreen API, falls back to a fixed fill-the-screen box on iPhone. Used in the Studio preview, `EditPlayer` and `ClipPlayer` (Lobby, post pages that profile tiles open).
- Fantasy page: `GuildTile` redesigned (per-guild color from id hash, spinning color edge, crest, blurred poster wall + fanned posters, big rank, this month's matchup pill). The separate "This month" matchup section was folded into the cards; an odd first card or a lone guild spans the row.

## 2026-12-25 — Feed edits: real video from the first frame, steady music
- Problem (Tyler's "Maximus Arc" post, 8 × 4s cuts from 6 videos): feed `EditPlayer` built the engine only on tap, so it started in still mode; cuts came before their players had rolled (rollLead up to 12s), so the first clips (on phones, most) showed only pictures. Music also stuttered: the engine suspended the AudioContext whenever the clip on screen buffered.
- Fixes: `EditPlayer` creates the engine and runs `preview()` once the post is ≥50% on screen and the page has had a tap (one warm feed post at a time via `warmOwner`). Engine option `smooth` (feed): a cold Play waits on a spinner for the warm players instead of starting on stills. Loop: the first clip is rolled in as cut `n = segments.length` (`cutAt`/`segOf`) and the loop cuts to it like any other cut. Music: short buffering no longer pauses audio (only stalls > 2.5s); the clip catches up by playback rate (1.5x / 0.5x) and seeks only for gaps > 2.5s.
- `preview()` no longer bails on browsers without `navigator.userActivation`.
- Root cause found live (console: `t.unMute is not a function` in `prebuffer`): slots 3–5 are made after the first three are ready, and prebuffer/prepare/pauseAll called YouTube methods on them before their onReady. That threw out of `preview()` (warm-up never rolled) and could throw inside `tick` during playback (stills / black). Fix: `Slot.ok` set in onReady, `live(slot)` guards in prebuffer/prepare/startStill/syncRolling/pauseAll; `silence()` is safe on unready players; `preview()` treats "nothing rolling yet" as moved, rolls before prebuffering, and nudges cued/unstarted warm players.
- Verified live after the fix: first pass of "Maximus Arc" = real video on all 8 cuts (≈3s spinner after Play, no stills); loop cut back cleanly. Second pass had one still (clip 2 not rolled across the loop), so `cutAt`/`segOf` now treat n ≥ clips as the next time around (n − clips) and `prepare` keeps rolling across the loop; at the wrap, slot segs ≥ clips are renumbered.

## 2026-12-25 — Lobby autoplay + faster starts
- `useFeedAutoplay(ref, play, stop)` in `components/media/bus.ts`: the player most in view (≥60%, settles 250ms, ties → higher on screen) plays; scrolling past stops it. Nothing autoplays before the page's first tap (browser rule); that first tap (not on a player) starts what's in view. A player you pause yourself stays paused until you play it or scroll away and back. Used by `EditPlayer` and `ClipPlayer` (`data-autoplay` marks them).
- `sharedAudio()` in engine: one AudioContext for every edit, resumed on the first tap/touch, so edits that start by themselves have sound on phones; `destroy()` no longer closes it.
- `EditPlayer` warms up about a screen ahead (`rootMargin: 100%`), and the post closest to the middle of the screen keeps the single warm-up (re-checked on scroll). `startWarm` waits only `PREROLL − 1.5 − first clip length` for clip 2; warm players stuck "cued" get nudged at most every 1.5s.

## 2026-12-25 — Daily quiz score + challenge picker
- Daily quiz showed 0/10 for Tyler (server had 6/10): `buildQuiz` depended on the whole movie list (expanded today) and on which posters were loaded, so the day's questions changed after he played and his saved answers were marked against new questions. From 2026-12-26 a daily quiz uses a frozen pool (`DAILY_POOL = 918` rows) and poster availability doesn't change the picks (a poster question without a poster becomes a text question). Saves now keep the questions with the answers; an older save without them shows the server's score (`myQuizScoreAction`).
- Challenge picker stuck on "Loading…" (likely a page left open across a deploy, so the old server action can't be reached): now times out after 12s / catches errors and offers Reload / Try again.

## 2026-12-25 — Edits as one video file (the TikTok model) + duel review
- Why: the YouTube-iframe stitching engine can't reach TikTok-level playback (YouTube's start overlay forces ~5s pre-rolls per clip, phones cap players, no frame control). YouTube footage can't be downloaded/rendered (ToS + copyright) — declined explicitly. So: edits made only of uploaded clips are rendered into one file at post time; YouTube edits keep the live engine.
- `components/studio/fxframe.ts`: all effect math as pure numbers (`fxFrame`), plus CLIP_FILTERS / TEXT_COLORS / OVERLAY_CSS. The engine's `paintFx` and the renderer both use it, so posts match the preview.
- `components/studio/render.ts`: `canRender(edit)` (every segment an upload) and `renderEdit(edit, onProgress, signal)`. One <video> per clip, preloaded, seeked and decoder-warmed; draws each frame to a 1280×720 canvas (filter, transform, overlays, fades/flash, text styles) and records canvas + a WebAudio mix (clip audio × clipVolume, song via `playMusic(..., out)` with rate/bass/reverb, sound layers, voiceover) with MediaRecorder (MP4 when supported, else WebM). Bitrate sized to stay under the 50 MB bucket limit. Real-time (takes the edit's length). Poster = small JPEG data URL.
- Tested headless (Chrome + puppeteer, local Range-capable server, two ffmpeg test clips, effects + song): valid 1280×720 MP4, duration within ~0.1s of the edit, frames show effects/text. NB: a server without Range support makes seeks snap to 0 (test artifact only; Supabase supports Range).
- Studio Post: if `canRender` → render (progress + cancel), upload to `studio-video/{uid}/render-*.mp4|webm`, post with `data.rendered {url, poster, type}` (server `cleanRendered` requires the uploader's own folder; poster must be a small data URL since the bucket only allows video types). A note by Post says whether the edit will be instant (own clips) or live (YouTube).
- Feed: `EditPlayer` → `RenderedEdit` for rendered posts: plain <video> (preload auto from 1.5 screens away), autoplay via `useFeedAutoplay`, falls back to muted autoplay + "Tap for sound", loop, progress, full screen. YouTube edits use `StitchedEdit` (the old engine).
- Quiz Duel results now list every question with the right answer and each player's pick/points (`QuizReview` in DuelRoom).

## 2026-12-25 — Header, profile post bar, guild cards in house style
- Removed the header Create menu (`CreateMenu.tsx` deleted); the Studio button is back in the header where it was.
- `components/templates/PostBar.tsx` ("Post a Tier list / Top 10 / Hot take / Starter pack / Studio edit"): used in the Lobby and on your own profile's Posts and Lists tabs (the Lists tab keeps "+ Saved list").
- `GuildTile`: dropped per-guild rainbow hues and the spinning conic edge (they broke the charcoal + one-gold design). Now: card border with gold hover glow, gold hairline on top, dimmed poster wall, a gold-outlined shield crest with initials in the display font, rank in gold display type, gold "Up/Won" pill, gold enter arrow.

## 2026-12-25 — Stills edits + easy uploads (instant edits)
- New segment kind `image` (official TMDB stills/posters, shown for end − start seconds). `studioStills(tmdbId)` / `studioStillsAction` (TMDB /movie/{id}/images: text-free backdrops first, then posters; image.tmdb.org sends ACAO:* so canvases stay untainted). Server: `STILL_URL` regex, length 0.3–10s, stills can't mix with YouTube clips, and an edit with stills must come with `rendered`.
- `components/studio/compositor.ts`: the frame drawer (shots: videos fit, near-16:9 stills fill, posters over a blurred copy; fxFrame effects, overlays, fades, words) + `loadShot` + `once`. Used by `render.ts` (recording) and `canvas-engine.ts`.
- `CanvasEngine` (canvas-engine.ts): the Studio's instant player for edits that `canRender` (uploads + stills only): same API as EditEngine (play/pause/seek/update/preview/destroy/playing), draws live with the Compositor, music via `playMusic`, layers, voice. Studio swaps engines automatically when the edit changes type. Tested headless: starts in ~90ms, cuts cleanly still→video→poster.
- Studio: clip picker tabs are now ⚡Stills · ⚡Your clips · YouTube · Popular · Saved (Stills default). `StillsPicker`: search a movie, tap shots (default motion: zoom in), shot length 0.8/1.5/2.5s, "Add 8 best". Stills get a length menu instead of speed/trim. Auto edit cuts instant edits on every beat or two (≥0.7s) and keeps stills' effects. Mixing guard (`addSegment`).
- `UploadPicker`: "Add clips from your camera roll" (multiple files; each uploads and lands whole, up to 10s; progress "Uploading 2 of 4"); the single-file trim flow stays below it.
- `/copyright` page (takedown + counter-notice) linked from the footer and the upload picker. Contact email is a placeholder: `[copyright contact email]` — Tyler must fill it in and register a DMCA agent with the US Copyright Office.

## 2026-12-25 — GIPHY clips (moving, instant, free)
- Why: the only free, legal source of moving movie footage that plays like TikTok. GIPHY's API is free with "Powered by GIPHY" attribution; studios post official moments there. Clips-with-sound endpoints are gated (approval via GIPHY) — not used.
- `utils/giphy.ts`: client-side search/trending (GIPHY requires client-side search) with `NEXT_PUBLIC_GIPHY_API_KEY`; returns the original MP4 exactly as returned (GIPHY: don't modify media URLs), a moving preview and a still. `GIPHY_MP4` regex for the server check. `GiphyMark` = "Powered by GIPHY" (picker, Studio stage, Lobby posts with GIPHY clips + credits).
- Segment kind `giphy` (silent MP4; `credit` = GIPHY channel). Server validates URL, 0.3s+ length, no mixing with YouTube. Stills no longer require a rendered file.
- `canCanvas(edit)` = no YouTube clips (uploads, photos, GIPHY). The Studio uses `CanvasEngine` for these; only `canRender` edits (uploads + photos) get recorded to a file — GIPHY content isn't recorded/stored by us. Lobby: `EditPlayer` → `RenderedEdit` (file) | `CanvasEdit` (CanvasEngine live, preloads 1.5 screens ahead, autoplay, loop, "Tap for sound" if audio isn't unlocked) | `StitchedEdit` (YouTube).
- Studio picker tabs: ⚡GIPHY (default) · ⚡Your clips · ⚡Photos (renamed from Stills) · YouTube · Popular · Saved.
- Needs: a GIPHY developer API key in Vercel as `NEXT_PUBLIC_GIPHY_API_KEY` (beta keys: 100 calls/hour; production upgrade via GIPHY's dashboard). Until then the GIPHY tab explains it isn't connected.

## 2026-12-25 — YouTube-first: smoother cuts, one-trailer edits
- Decision: YouTube is the main footage source (HD, every movie); GIPHY/Photos moved under "More" in the clip picker; tabs now Movies · Popular · Your clips · Saved (Movies default).
- Engine cut logic: if the next clip isn't ready (not playing yet, or rolled < PREROLL−0.5s so YouTube's start-up title could show), the clip on screen keeps playing up to 2–3s (`overrun`) instead of switching to a still; when the next clip reveals late it starts from its first frame (`reveal` shift clamp widened to −4s) and gives up that time at its end, keeping later cuts on the beat. Still-picture fallback only if the current clip can't keep rolling or after 3s. Effects clamp `local` to the clip length during an overrun.
- `startWarm` waits only `PREROLL − 3 − first clip length` for clip 2 (overrun covers the rest).
- Studio: "Auto-cut" button in the YouTube picker (whole video → beat cuts; adds it and asks for a song if none). `autoEdit(only?)` accepts sources; YouTube min cut 1.8s for a single trailer, 2.6s for several videos (was 3.2s, whole bars).
- Removed the "plays live / slower" note by the Post button.

## 2026-12-26: Challenge picker speed + tappable profiles
- ChallengeButton prefetches the friend list on page load; reopening shows it instantly and refreshes quietly. `challengeable` is one joined query; `challengeListAction` runs the premium check alongside it.
- New `src/components/profile/ProfileLink.tsx` (client): wraps a name/picture to open `/u/<id>`, stops the tap reaching the row. Used in the duel lobby and standings, monthly-challenge board (profile icon; the name still opens that person's lineup), guild standings, box score, matchup card, draft order (pre-draft), Awards Night chat, guild roster (not bots). The live draft board is left alone so a tap can't pull someone out mid-draft.

## 2026-12-28: Default-on notifications (friends, daily quiz, what's new)
- New push categories in `src/utils/push.ts`: friends (`friend_post`), daily (`daily_quiz`), highlights (`highlight_*`). All on unless turned off; the settings list picks them up automatically.
- `friendPosted()` in notifications.service tells followers when someone posts (edit, clip, recast, list, arcade share, rating posted to the Lobby). At most one per friend per day (dedupe `friendpost:<poster>:<day>`), runs in `after()`.
- `/api/cron/evening` (22:00 UTC, about 5pm ET, in vercel.json): phone-only quiz reminder for people with notifications on who haven't played today (Eastern day), plus bell+phone "List of the week" and "monthly challenge is open", once each (dedupe keys).

## 2026-12-28: Certified Critic + Studio scrubbing
- Certified Critic (`src/utils/certified.ts` rules, `services/certified.service.ts`, `components/critic/*`): 20 written reviews (50+ chars), 50 ratings, photo, username, bio, top 4, 30 days a member. Worked out live (nothing stored). Badge on the profile header; your own profile shows a checklist with progress and links. Not yet in the Lobby/feeds (would need a stored flag + daily job).
- Studio: `StageScrubber` filmstrip under the stage; press and drag anywhere, a card shows the clip, movie and time; the stage follows (seeks throttled ~140ms), exact seek on release; arrow keys nudge.
- engine `startWarm`: in the Studio (not `smooth`) play starts on the warm player immediately instead of waiting for YouTube's overlay to clear. The feed still waits.

- 2026-12-28 deploy fix: friendPosted is called from server actions inside after(); never import notifications.service (or anything pulling web-push / next/server after) into a service that client components import (studio, clip, recast, arcade-stats).

## 2026-12-28 (pm): Studio pristine pass
- Reverted the Studio instant-reveal: a player is never shown before its hidden head start is done (that's what kept YouTube's pause button/title off screen). The paused preview keeps the clip at the playhead rolled, so play is instant when it's clean.
- Drafts sync: `studio_drafts` table (migration 20261228120000, owner-only RLS). drafts.ts keeps localStorage and mirrors to the account; `syncDrafts()` merges newest-wins on open and when the tab comes back. Studio only saves on real changes (signature check), so opening a draft never bumps its time and overwrites a newer copy. Voiceover stays on the recording device (hasVoice kept).
- Lobby: warm pool of 2 posts (the one on screen and the next), warming from two screens away; feed startWarm no longer waits for the next clip (overrun covers it).
- Cover: `EditData.cover` (cleanCover: small JPEG data URL, TMDB still, or i.ytimg frames incl. hq1–3). `CoverPicker` under the scrubber; "Use the frame at the playhead" for your own clips. Lobby uses the cover.
- Scrubber card shows the exact frame for uploaded clips (FramePeek); YouTube clips show the clip picture (YouTube gives no per-moment frames).

- 2026-12-28 speed: engine builds only the players a post needs (3 + one per cut, max 6/4), never re-nudges a still-loading (-1) player more than every 5s (each nudge restarted the load), and the feed start waits up to 40s once a warm player is rolling instead of throwing it away at 15s. Measured live before this: a warmed post started 0.77s after scrolling to it; a cold first post took 35s.
- 2026-12-28 speed 2: before the first tap the closest post builds its players (no playback); after it, posts warm one at a time in order of distance (engine `ready` getter = a warm player is clean). Live before this: cold first post 25s (players took ~4s each to load on Tyler's Mac), warmed post 0.77s.
- 2026-12-28 timeline: Auto-cut from the clip picker now adds its cuts after what is there (it used to replace the whole timeline); cuts made together share `group`, and a selected cut offers "Delete all N cuts" (older edits: all cuts from the same video). Timeline header has Clear (undoable).
- 2026-12-28 chrome flashes (seen live in screenshots): YouTube players were paused while fading out (120ms opacity transition), so their pause screen (title, buttons) flashed at every cut and at start. YT wraps now have no transition and are hidden before any pause (endPreview, reveal, pauseAll). Cuts and the loop-back only reveal a clean player (PLAYING, past PREROLL, within -1.2..3s of its start) and never seek right before revealing; otherwise the current clip overruns up to 6s.
- 2026-12-28 own words: `src/utils/own-words.ts` (`{...ownWords}` on a textarea) blocks paste and drag-drop with a short note; on every review and caption box (rating slider/bar/log, post prompt, lobby caption, recast, clip, list share, Studio caption). Client-side only. List descriptions and the guild owner note are left alone.

## 2026-12-28 (eve): Speed + first design cleanup
- Auth: server `createClient()` wraps `auth.getUser()` to use `getClaims()` (verifies the signed token locally; falls back to the auth server with legacy keys). proxy.ts uses getClaims too. Was 2–3 auth round trips per page.
- `experimental.staleTimes { dynamic: 30, static: 300 }`: visited pages come back instantly.
- loading.tsx at the (marketing) and (app) group roots: every page shows a skeleton the instant a link is tapped.
- Parallelized: profile (~8 sequential rounds → 2; theme-song lookup capped at 1.2s, in parallel), dashboard, single post (/r), header lookups.
- Design: one gold accent everywhere (Arcade cabinets, ArcadeCard labels, dashboard tiles/tickets, NeonTile restyled to charcoal + gold); every page h1 is Fraunces semibold (no black/extrabold); Arcade title plain; Lobby drops its duplicate people search (header search finds people) and only suggests people you don't follow; Wrapped banner moved to the top of the dashboard.
- 2026-12-28 no emojis in the UI: replaced with plain words or lucide icons (Film placeholders, Trophy, Star/Clapperboard in GOAT, "BO/Reviews/Bonus" on matchup cards, "N likes · N comments" on profile tiles, Studio presets/vibes, guild playoffs/awards/history, invite text, push welcome). The quiz share grid keeps its squares (stored in result data).
- 2026-12-28 welcome steps: `/welcome` (app group) with `WelcomeFlow`: four favorites (search, saved by `welcomeTopFourAction`, TMDB picks imported), follow people (findPeople, not-yet-followed), today's quiz. "Skip" on each step and "Skip all". New accounts land there from /auth/callback (account < 15 min old, not reset-password/invite) and from password sign-up with an instant session; it then continues to `next`.
- 2026-12-28 notifications: every push now also has a bell row (daily quiz via notify with dedupe quiz:<day>; the welcome push via notify, dedupe welcome). NotificationBell sets/clears the Home Screen app badge from the unread count.
- 2026-12-28 quiz marks: results are "●" right / "○" wrong (share text and Lobby detail); the parser still reads old 🟩/🟥 results. Result screen shows gold dots / empty rings; Lobby film strip uses a gold ring + small gold check for right, dimmed tiles for wrong (no green/red).
- 2026-12-28 friends of friends: findPeople (no query) ranks people followed by people you follow first and returns `mutuals` (names); Lobby sidebar and welcome step show "Followed by X and Y".
- 2026-12-28 invite links: `/?ref=<member id>` (any page): proxy stores fp_ref cookie for signed-out visitors; `applyReferral` (services/referral.service.ts) follows both ways on sign-up (callback for new accounts, password sign-up with session). Own profile header: "Invite friends" (share/copy) replaces the My Wrapped button (still in the avatar menu).
- 2026-12-28 phone draft room: `MobileDraft` (lg:hidden) with an "on the clock" banner (vibrates and jumps to Players when your turn starts), season-month coverage marks + picks count, sticky tabs Players / Queue / My team / Board, 2-column poster grid with rank, month (gold when it fills an open month), queue star and a one-tap Draft button (opens the usual confirm). Desktop keeps the existing room (hidden below lg).
- 2026-12-28 guild chat + Monday recap + worldwide gross (migration 20261228130000, approved by Tyler, NOT yet applied):
  - guild_messages gains `kind` ('chat'|'event') and nullable user_id. Chat tab at /guilds/[id]/chat (GuildChat, tall). Every logActivity entry (trades, Vault wins, drops, joins, draft) also posts an 'event' moment via postEvent. New messages/moments notify other members (kind guild_chat, push category "guild", at most once per 15 min per guild; simulations silent). Reads fall back if the kind column isn't there yet.
  - weekly_points + services/weekly-recap.service.ts, run from the daily cron on Mondays (ET): saves season points per team; from the second week, posts "Week in review" in chat and notifies each member ("your week, +12.4 FlicksPoints, 2nd of 6").
  - movie_stats.world_box_office_usd from TMDB revenue in the stats refresh (falls back if the column is missing). Not used for guild points or rankings yet: waiting on an accuracy spot-check against known domestic/worldwide numbers.
- 2026-12-28 draft recap card: services/draft-recap.service.ts (grade via gradeDraft on preseason projections, rank of N, steal of the draft), image at /api/draft-card/[guildId] (1080×1350, signed-in member only); DraftCompleteScreen gets "Share your draft card" (shares the image file on phones, else opens it; stops the auto-redirect), gold/charcoal restyle.
- 2026-12-28 DYNASTY (approved by Tyler; rules locked; NOT built yet beyond migration 20261228140000, not applied):
  - Guild setting `dynasty`. Movies reset every season; every actor/director on a roster carries into next season (rosters are per season_year, so rollover = new season's rosters for the same guild with talent copied).
  - Futures: ONE bench spot per team may hold a movie releasing in a later season (`roster_movies.future`). It takes a real roster spot (Tyler's call), scores nothing until its season, and moves into that season's roster at rollover; delays/cancellations are the owner's risk. Draft pool + Vault need a "Futures" filter for dynasty guilds; pick/claim validation must allow one future.
  - Rookie draft at the start of each new dynasty season: actors/directors whose first lead role or first wide-release directing job came in the last 2 years; order = worst record first.
  - Plan: wire futures into draft pool/validation/lineups/scoring, then the season rollover + rookie draft; test with simulator bot seasons before anything goes live.

## 2026-12-28 — Lobby speed, trailers, Studio instant Play
- Lobby feed: ratings and Lobby posts fill in parallel; likes/comments for both kinds load in one round; people suggestions run in two rounds. Measured ~0.4s (was 2.2–2.8s).
- The real cost was `getAllTimeLookup` (~1000 TMDB searches) on every Arcade card render. It's now `unstable_cache`d for a day; the Lobby page calls it in `after()` so the build finishes after the response (a capped race alone never let it finish/save). Person photos cached per name for a week.
- Trailers: movie pages get every TMDB trailer/teaser; `MovieTrailer` listens for YouTube onError 100/101/150 (age-restricted / embed blocked) and moves to the next, else shows "Age-restricted. Watch on YouTube". Age-restricted videos cannot play in any embed, verified users or not.
- Studio editor Play is instant (`instant = !on.smooth` in startWarm): if no warm player is clean, the nearest one seeks to the frame and is shown at once, YouTube's title showing briefly like the clip picker. Cuts are still rolled in hidden. The Lobby (`smooth`) still waits for a clean start.
- Auto-fill: new guilds and sims are created with `auto_fill: true` in code (the column default is still FALSE; no migration). Only a Premium commissioner can turn it off (`updateLeagueRulesAction` checks `isPremium`; settings switch locked otherwise). Listed as the "Strict lineups" Premium perk. On 12-28 no real guild had it off.
- Sims: `startBotLineups` runs at the start of each `advanceSimulation`, so bots start their most anticipated movies and talent where nothing's set (they scored 0 in no-auto-fill guilds before).
- Draft page: the viewer's pool drops movies/actors/directors once that role's picks are full. Phone draft room: role chips, compact clock, desktop header/status hidden under lg; no Nudges pop-ups on /draft.
- Practice box office: free data only has final domestic totals, so sims estimate the first 4 weeks (`utils/sim-box-office.ts`: share of final by release month and genre, then a typical day-by-day build curve while the window is open). A real day-28 snapshot (`movie_window_stats.captured_at` 27–40 days after release) is used when present. Breakdown rows carry `box_office_usd` in sims so the box score shows the number the points used. Box Office Mojo forbids scraping (and blocks Anthropic's crawlers); The Numbers needs an OpusData license; Tyler chose free + estimate (12-28).
- Awards dates: `AWARDS_DATES` now has real Oscar nominations/ceremony dates for 2015–2026.

## 2026-12-28 — Next season + dynasty (stage 1)
- Guilds were single-season. `services/dynasty.service.ts`: `seasonComplete` (playoffs final, or all matchups final with no playoffs), `startNextSeason` (owner only): new rosters for season+1, bumps `guilds.season_year` (sims also reset `sim_date` to next-04-01), logs it. The normal draft flow then runs for the new season (drafts are unique per guild+season).
- Dynasty (`guilds.dynasty`, Settings → Seasons switch): rollover copies `roster_people` (acquired_via 'keeper') and any `roster_movies.future` whose release lands in the new season; createDraftAction orders dynasty drafts worst record first (`worstFirstOrder`).
- Future spot: Vault shows next season's movies for dynasty guilds (`VaultView.futures/hasFuture`); a winning bid lands with `future=true` (one per team; swap by dropping the current one). It takes a roster spot, never scores this season (outside the season window), shows under "Future spot" on My Team.
- Pending: rookie-draft size and talent limit (asked Tyler 12-28); rookie eligibility filter in the talent pool.
- Lobby PromoSlot hides "Go Premium" for members and "start a guild" for people in one.

## 2026-12-29 — Lobby player, Certified, dynasty rookie draft, bots, ratings filter, onboarding, share cards
- Lobby YouTube edits (engine.ts, smooth path): Play holds on the clip's picture (spinner, clock + music held: `holding`) until the player is rolling on the frame, then video + music start together (`release()`); 20s safety. `keepGoing()` nudges players YouTube leaves "unstarted". iPhone/iPad (`mutedOnly`) play YouTube clips muted (no programmatic unmute there); music/voice still play. Old 15s timeout→startFresh loop removed (FEED_GRACE → startOnStill).
- Player controls: `media/Scrubber.tsx` (tap/drag, seeks on release), `media/PlayerControls.tsx` (play/pause, mute), `media/mute.ts` feed-wide mute (localStorage). Engines have `setMuted()`; `playMusic` returns `StopMusic` (`.el` for plain playback) and takes an `out` gain.
- Full screen: on an upright phone in the fallback mode the box is rotated 90° to fill the screen (`fs.boxStyle`).
- Certified Critic: reviews need 100+ chars and pass `utils/review-quality.ts` (`reviewProblem`); duplicates count once. `ReviewHint` under review boxes.
- Draft room: confirm closes instantly (optimistic `pending`); `pickMovie` returns after your pick, bot picks run in `after()` and arrive via realtime.
- Dynasty (Tyler 12-29): continuing seasons draft 1 actor + 1 director + all movie rounds (`draftTalentPicks`); kept talent excluded from pool/bots/recordPick (`keptTalentKeys`); over-limit notice in Talent Vault.
- Bots: draft by popularity weighted toward months they lack; in sims they bid in the Vault each bid run (`startBotBids`).
- Ratings: `counted_ratings` view (migration 20261229100000, applied) feeds movie/person/performance stats; excludes accounts <1 day old, 15+ ratings/min bursts, flat 10+ same-score accounts. Impact at launch: 0 of 93.
- Welcome flow step 3 is now "Get in a guild" (code / start / practice season); GetStarted links practice too.
- Share images: opengraph-image.tsx for /r/[id], /lists/[id], /movies/[id] (`components/og/frame.tsx`).
