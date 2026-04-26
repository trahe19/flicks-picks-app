# Implementation Log — Flicks Picks
_Generated: April 26, 2026_

---

## ✅ What Was Built

### Phase 1 — Foundation
- `src/lib/env.ts` — `@t3-oss/env-nextjs` schema with all required env vars validated at startup
- `src/lib/supabase/client.ts` — browser Supabase client (uses `@supabase/ssr`)
- `src/lib/supabase/server.ts` — server Supabase client + `createServiceClient()` for admin ops
- `src/middleware.ts` — session refresh, protected route guard, auth path redirect
- `src/providers/` — ThemeProvider (next-themes, dark default), QueryProvider (TanStack Query v5), AuthProvider (session subscription)
- `src/app/layout.tsx` — root layout with all providers, updated metadata
- `src/app/globals.css` — cinema-themed OKLCH color palette (amber/gold primary, near-black background)
- `next.config.ts` — image domains for TMDB, OMDB, Supabase Storage, Google avatars
- `src/utils/season.ts` — April→March season utilities

### Phase 2 — TypeScript Types
- `src/types/database.ts` — full hand-authored Database type (replace with `supabase gen types` once schema is live)
- `src/types/{guild,critic,movie,draft,matchup,scoring,invitation}.ts` — all domain models
- `src/types/index.ts` — barrel re-export

### Phase 3 — Mock Data
- `src/mocks/data/{profiles,guilds,guild_critics,movies,movie_stats,drafts,draft_picks,rosters,roster_movies,matchups,matchup_scores,invitations}.json`
- All shapes match the Supabase schema exactly

### Phase 4 — External API Clients (server-only)
- `src/lib/tmdb/client.ts` — movie search, details, videos, poster URL helpers
- `src/lib/omdb/client.ts` — movie by IMDB ID, title search, box office / awards / RT score parsers
- `src/lib/youtube/client.ts` — trailer search fallback

### Phase 5 — Service Layer
- `src/services/auth.service.ts` — CRUD for profiles
- `src/services/guild.service.ts` — guild CRUD, critic membership, invite code, free-tier limit enforcement
- `src/services/movie.service.ts` — movie catalog, search, available-for-draft filter
- `src/services/draft/draft.service.ts` — draft lifecycle, pick recording, current picker resolution
- `src/services/draft/strategies/{snake,linear,auction}.strategy.ts` — GoF Strategy pattern for draft formats
- `src/services/draft/strategies/index.ts` — strategy registry
- `src/services/scoring.service.ts` — per-movie and per-critic scoring, matchup score persistence
- `src/services/matchup.service.ts` — matchup queries, standings aggregation, round-robin schedule generation
- `src/services/invitation.service.ts` — create/accept/query invitations

### Phase 6 — Database Migrations
- `supabase/migrations/001_initial_schema.sql` — all tables with constraints and indexes
- `supabase/migrations/002_rls_policies.sql` — RLS enabled on all tables with helper functions
- `supabase/migrations/003_functions_and_triggers.sql` — auto profile creation, updated_at triggers, guild limit enforcement, auto roster creation

### Phase 7 — UI Components
**shadcn-compatible base:** `card`, `input`, `label`, `badge`, `avatar`, `separator`, `skeleton`, `select`, `dialog`
**Layout:** `AppShell`, `Navbar`, `PageHeader`, `EmptyState`
**Auth:** `GoogleButton`
**Guild:** `GuildCard`, `GuildForm`, `InviteForm`
**Movie:** `MovieCard`, `MovieSearch`
**Draft:** `DraftBoard`
**Roster:** `RosterCard`
**Matchup:** `MatchupCard`, `MonthPicker`, `StandingsTable`
**Dashboard:** `StatsCard`
**Profile:** `ProfileForm`

### Phase 8 — Pages & API Routes
- `/` — marketing landing page
- `/login` — Google OAuth sign-in
- `/auth/callback` — OAuth code exchange
- `/dashboard` — stats + guild list
- `/guilds` — all guilds for current user
- `/guilds/new` — create guild form
- `/guilds/[guildId]` — guild overview: standings, critics, invite
- `/guilds/[guildId]/draft` — draft board
- `/guilds/[guildId]/roster` — roster view per critic
- `/guilds/[guildId]/matchups` — monthly matchups + standings
- `/matchups` — convenience redirect to first guild
- `/profile` — edit profile, view guilds, delete account
- `/admin/guilds` — admin: all guilds table
- `/admin/critics` — admin: all critics table
- `/invite/[token]` — invitation acceptance page
- `POST /api/guilds` — create guild
- `POST /api/invitations` — send invitation + Resend email
- `GET /api/movies/search` — movie search for draft board
- `POST /api/movies/enrich` — admin: enrich movie from TMDB/OMDB/YouTube

---

## 🔧 Cleanup Items You Must Do Before Going Live

### Critical (must fix before live mode)

1. **Supabase service role key** — `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` is currently set to a placeholder (`REPLACE_WITH_SERVICE_ROLE_KEY`). Get the real value from:
   **Supabase Dashboard → Project Settings → API → `service_role` key**
   This key is required for admin operations and the auth trigger.

2. **Run database migrations** — The three migration files need to be applied to your Supabase project:
   ```
   supabase db push
   ```
   Or paste them manually in **Supabase SQL Editor**.

3. **Enable Google OAuth in Supabase** — Go to:
   **Supabase Dashboard → Authentication → Providers → Google**
   Add your Google OAuth credentials. Callback URL: `https://jplcaczzdzzgbtievrxo.supabase.co/auth/v1/callback`

4. **Flip the mock data toggle** — When ready for live Supabase:
   ```
   NEXT_PUBLIC_USE_MOCK_DATA=false
   ```

5. **Set `NEXT_PUBLIC_APP_URL`** to production URL before deploying.

6. **Auth callback in `(app)/layout.tsx`** — The mock bypass (`process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true"`) skips auth. Remove this when going live.

### Important (do soon)

7. **Draft real-time** — The `DraftBoard` component renders correctly but the `onPick` callback on the draft page is a no-op stub (`async () => {}`). The live draft pick flow needs:
   - A Server Action or `POST /api/drafts/[draftId]/picks` route that calls `recordPick()`
   - Supabase Realtime subscription in `DraftBoard` to refresh picks without page reload
   - Timer countdown wired to `time_per_pick_seconds`

8. **`radix-ui` packages** — The existing `radix-ui` package in package.json is a bundle. The new components (`label`, `avatar`, `separator`, `select`, `dialog`) import from individual `@radix-ui/*` packages which may not be installed. Run:
   ```
   npm install @radix-ui/react-label @radix-ui/react-avatar @radix-ui/react-separator @radix-ui/react-select @radix-ui/react-dialog
   ```

9. **`supabase gen types`** — Once migrations are applied, replace the hand-authored `src/types/database.ts` with the generated version:
   ```
   npx supabase gen types typescript --project-id jplcaczzdzzgbtievrxo > src/types/database.ts
   ```

10. **Email invitations** — Resend API key is a placeholder. Sign up at resend.com, verify your sending domain, and update `.env.local`.

11. **Profile page server action** — The `handleUpdate` function in `profile/page.tsx` uses a Server Action. Verify `experimental.serverActions` in `next.config.ts` covers your deployment origin.

12. **Admin access in mock mode** — Admin pages bypass the `is_admin` check when mock data is enabled. This is intentional for development but must be removed before production.

13. **`OPENDB_BASE_URL_API_KEY` in .env.local** — This old key is unused (replaced by `OMDB_API_KEY`). Safe to remove.

14. **Draft page `onPick` prop** — The `DraftPage` passes `async () => {}` as `onPick`. Replace with a real Server Action or client-side fetch to `POST /api/drafts/:id/picks`.

15. **Matchup schedule generation** — `generateMatchupSchedule()` in `matchup.service.ts` needs to be called when a guild is created/ready. Hook this up in a guild setup flow or admin action.

16. **Scoring cron** — `calculateAndSaveMatchupScores()` should run at end-of-month. Wire to a Supabase Edge Function or a cron job.

17. **`MonthPicker` `onSelect` on server page** — The `matchups/page.tsx` uses `MonthPicker` as a server component but passes `onSelect={() => {}}`. Convert to use URL `?month=X` query param with client-side navigation (needs a small client wrapper component).

### Nice to have

18. **Movie posters in mock** — Mock poster URLs point to `image.tmdb.org/...mock-*` paths which will 404. Replace with placeholder images or use a real small TMDB movie set.

19. **TypeScript strict checks** — Run `npx tsc --noEmit` and fix any remaining type errors before production.

20. **`@t3-oss/env-nextjs` skips missing YOUTUBE/RESEND keys** — Both are optional in the schema (`z.string().optional()`). Add `SKIP_ENV_VALIDATION=true` to CI if you don't want the build to fail when they aren't set.

---

## 📦 Required npm Installs

The following packages are used in new components but may not be installed:

```bash
npm install @radix-ui/react-label @radix-ui/react-avatar @radix-ui/react-separator @radix-ui/react-select @radix-ui/react-dialog
```

---

## 🔑 Environment Variables — Full Reference

| Variable | Required | Source |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | ✅ | Supabase Dashboard → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Supabase Dashboard → API (publishable key) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✅ live | Supabase Dashboard → API (service_role key) |
| `NEXT_PUBLIC_USE_MOCK_DATA` | ✅ | `true` for dev, `false` for prod |
| `TMDB_TOKEN` | ✅ enrichment | TMDB developer account |
| `OMDB_API_KEY` | ✅ enrichment | omdbapi.com |
| `YOUTUBE_API_KEY` | optional | Google Cloud Console |
| `RESEND_API_KEY` | optional | resend.com |
| `RESEND_FROM_EMAIL` | optional | Verified Resend sender |
| `NEXT_PUBLIC_APP_URL` | ✅ prod | Your deployment URL |

---

## Architecture Notes

- All Supabase access is routed through `src/services/` — no component imports Supabase directly
- Mock/live toggle is resolved at the service level; components are unaware
- Draft format selection uses the Strategy pattern — add new formats by implementing `DraftStrategy` and registering in `strategies/index.ts`
- `draftable_type` enum is extensible — actors and directors can be added by implementing the `Draftable` interface in `src/types/movie.ts`
- Season (April→March) logic is isolated in `src/utils/season.ts`
