# CLAUDE.md — read this first

This file is the shared brain for **everyone working on Flicks Picks, human or AI**.
Two people collaborate here, each with their own Claude. The Claudes can't talk
to each other directly — they coordinate through this repo:

1. **This file** — project facts, rules, and how we work.
2. **`docs/ROADMAP.md`** — what's done, what's next, and who owns each task.
3. **`docs/AI_HANDOFF.md`** — a running log. Every Claude session ends by adding
   a short entry; every session starts by reading the latest entries.
4. **GitHub Issues + Pull Requests** — the unit of work and the place to discuss it.

## Session checklist (Claude: do this every time)

**At the start**
1. `git pull` on `main`, then read `docs/AI_HANDOFF.md` (latest entries first) and `docs/ROADMAP.md`.
2. Confirm which task you're on and that nobody else owns it (ROADMAP owner column / the GitHub issue assignee).
3. Create a branch: `<name>/<short-task>` (e.g. `tyler/email-invites`, `grant/waiver-wire`).

**While working**
- Small, focused commits. Run `npx tsc --noEmit` and `npx eslint` on touched files before committing.
- Never commit secrets. `.env*` is gitignored — keep it that way. Use `[placeholders]` in docs.
- Database changes go **only** in a new file under `supabase/migrations/` (timestamped name).
  Never edit an old migration. Note in the PR that a migration must be applied.

**At the end**
1. Push the branch and open a Pull Request describing what changed and how to test it.
2. Add an entry to `docs/AI_HANDOFF.md` (template inside that file).
3. Update `docs/ROADMAP.md` status/owner if it changed.
4. The *other* person reviews and merges. Don't merge your own PR unless the other person said so.

## The game (source of truth: `/how-to-play` page)

- **Guild** = league, **critic** = player. Free accounts can be in 2 guilds.
- **Season** runs April → March. `currentSeasonYear()` in `src/utils/season.ts`.
- **Draft**: live snake (or linear) draft. Pool = this season's US theatrical releases from the
  start of the current month to March 31, most anticipated (TMDB popularity) first.
  Pick clock per pick; when it expires the critic's top queued movie is picked, else the
  server auto-picks the most anticipated available (`autoPickIfExpired`).
- **Matchups**: one head-to-head per month. Schedule is created when the draft completes, only
  for months that haven't ended. Odd critic count → one bye per month (no W/L).
- **Scoring** (per month — only what a movie earns *during* that month):
  - Box office: **1 pt per $10M** gained
  - Reviews: **average score out of 10** (RT/10, Metacritic/10, IMDb), counted once when reviews land
  - Awards: **½ pt per award win**
  - Defaults live in `DEFAULT_SCORING_CONFIG` (`src/types/database.ts`) and the `guilds.scoring_config` column.
- **Standings**: wins, then fewest losses, then points for.

## How it runs

| Piece | Where |
|---|---|
| App | Next.js 16 (App Router) + React 19 + Tailwind 4 + shadcn — `src/` |
| Hosting | Vercel project **flicks-picks-app** → https://flicks-picks-app.vercel.app (auto-deploys `main`) |
| Database/auth | Supabase project `vcqiukoyqcrggfwbloss` (Postgres + RLS + Realtime + Google sign-in) |
| Movie data | TMDB (catalog, posters, worldwide revenue) + OMDb (RT/Metacritic/IMDb, awards, domestic BO) |
| Nightly job | Vercel Cron → `GET /api/cron/daily` (`src/services/jobs.service.ts`) |

**Daily job** (also runnable from *Profile → Admin tools*): sync season catalog (Mondays / 1st /
when thin) → refresh stats for rostered movies → snapshot month-start stats
(`movie_stats_snapshots`) → finalize ended months (winners) → recompute live scores.

**Key files**
- `src/services/` — all data access (UI never calls Supabase directly)
  - `draft/draft.service.ts` — picks, turn enforcement, auto-pick, draft completion
  - `catalog.service.ts` — TMDB/OMDb sync, stats refresh, snapshots
  - `scoring.service.ts` — monthly delta scoring
  - `matchup.service.ts` — schedule, matchups, standings
  - `guild.service.ts` — guilds; joining by code uses the `join_guild_by_code` DB function
- `src/lib/supabase/{server,client,admin}.ts` — user-scoped vs service-role clients.
  `admin.ts` bypasses RLS: server-only, for system jobs.
- `supabase/migrations/` — the full schema, in order.

## Environment variables

Set in `.env.local` (local) and in Vercel → Project → Settings → Environment Variables.
Values are shared privately (password manager) — **never in chat, commits, or issues**.

| Name | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase (public) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key (server only) |
| `TMDB_TOKEN`, `OMDB_API_KEY` | Movie data |
| `CRON_SECRET` | Protects `/api/cron/daily` |
| `NEXT_PUBLIC_APP_URL` | Public site URL |
| `NEXT_PUBLIC_USE_MOCK_DATA` | `true` = offline mock data, `false` = live |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL` | Optional — invite emails (without it the UI shows a copyable link) |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional — bot check on email invites |

Local dev: `npm install && npm run dev` → http://localhost:3000

## Core Architecture Rules

* separate concerns clearly across UI, application logic, data access, and utilities
* avoid large monolithic files; prefer small, focused modules
* keep page files thin; move logic into components, services, and helpers
* do not couple UI components directly to Supabase queries
* route all database and external service access through dedicated data/service layers
* prefer server-side data access where appropriate for security and simplicity
* keep client components minimal and only use them when interactivity requires it

## Supabase Rules

* centralize Supabase client setup in dedicated files
* separate browser/client Supabase usage from server Supabase usage
* keep auth, database queries, and storage logic out of presentational components
* use typed data models where possible
* validate inputs before writes or mutations
* enforce row-level security assumptions explicitly in code comments where relevant
* never expose sensitive keys or server-only logic to the client

## Mock Data and API Strategy

* during design and early development, create placeholders for external APIs and unfinished backend integrations
* store mock responses in clearly named JSON files under `/src/mocks/data` unless another location is specified
* add a clear toggle or provider-based mechanism to switch between mock and live data
* ensure mock data matches expected production shapes
* allow UI development to proceed independently of live backend readiness
* do not hardcode mock objects directly inside page or component files unless the example is intentionally tiny

## UI and Styling Rules

* maintain a consistent, abstracted design system across all pages
* prefer shared tokens, reusable layout primitives, and common UI patterns
* do not muddy code files with excessive styling clutter when styles can be organized cleanly elsewhere
* keep styling responsive and mobile-friendly by default
* use a consistent approach across the app; avoid mixing unrelated styling paradigms without reason
* extract repeated layout or styling patterns into reusable components

## Next.js Conventions

* prefer server components by default
* use client components only for interaction, browser APIs, or stateful UI that truly requires them
* keep loading, error, and empty states explicit
* keep route handlers, server actions, and services narrowly scoped
* use environment variables cleanly and document required values
* prefer clear folder organization over clever abstractions

## Code Quality

* avoid duplication
* use clear and predictable naming
* keep functions focused and readable
* include basic error handling for data access and async flows
* explain non-obvious architectural decisions briefly in comments when needed

## When Assisting

Before generating large amounts of code:

1. propose the architecture
2. identify server vs client boundaries
3. define how Supabase will be accessed
4. define mock/live data strategy if relevant
5. then implement in small, logical steps
