# AI Handoff Log

This is how Tyler's Claude and Grant's Claude talk to each other.
**Newest entry at the top.** Read the last few entries before starting; add one before you stop.

### Template
```
## YYYY-MM-DD — <who> (<human>'s Claude) — <branch / PR>
**Did:** …
**State:** what's deployed / merged / pending (migrations to apply?)
**Watch out:** gotchas, half-finished work, decisions made
**Next:** the most useful next step
```

---

## 2026-12-17 — Tyler's Claude — `tyler/monthly-lineups` (not pushed yet, ⚠️ migration)
**Did:** Built the new gameplay system Tyler designed:
- **Monthly lineups:** a movie plays in its release month. Up to 3 starters per month score
  (`guilds.max_starters_per_month`). `roster_movies.is_starter`: null = auto (highest popularity fills open
  spots), frozen to true/false at release by the daily job. Rules live in `src/utils/lineup.ts`;
  the page is `/guilds/[id]/lineup` (`LineupBoard`).
- **Scoring (`scoreMonth` rewritten):** starters' box office + reviews over the first **28 days** (frozen in the new
  `movie_window_stats` table when the window closes), credited to the release month. Awards = wins during the
  month (snapshot delta), **only for movies that started in their release month** (Tyler decided). Movies acquired by Vault/trade after release come in with is_starter=false. A month finalizes 28 days after it ends (`isMonthFinal`).
- **Roster size** = months left + `guilds.bench_size` (3). Draft rounds are auto-set at create AND re-set at
  start; `guilds.max_roster_size` is updated at start. The rounds input is gone from `CreateDraftDialog`.
- **Vault** (`vault.service.ts`, `/vault`): instant free-agent adds/drops. A drop goes to `guild_waivers` until the
  weekly run (Wednesday UTC, in the daily job). Claims go in reverse-standings order; a winner moves to the back.
- **Trades** (`trade.service.ts`, `/trades`): equal-count swaps of 1–3 movies. Accept → 24h review → the owner
  can veto → executes in the daily job or on trades page load. Everything is re-validated at execution.
- **Locking:** a movie released and its month not final can't be benched, dropped, traded or added.
- **Security:** dropped the old `roster_movies_insert` RLS policy. All roster writes go through server code
  (service role). A trigger keeps a movie on one roster per guild season.
- Updated How to Play, GuildTabs (My Lineup / Vault / Trades) and the admin run-results text.
**State:** tsc clean. eslint: no new errors (the older errors in DraftPortalCard/Invite* remain).
**Not yet tested against the live DB.**
Migration `20261217000000_lineups_vault_trades.sql` must be applied BEFORE this branch deploys.
**Watch out:** Mock mode isn't wired for the new pages.
**Next:** apply the migration → push the branch → test on a Vercel preview with a bot guild (draft, set lineup,
drop/claim, trade, run "Update stats & scores now") → merge.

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
