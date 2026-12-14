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
