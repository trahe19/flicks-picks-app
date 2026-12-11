# Roadmap

Owners: **Tyler** · **Grant** · *unassigned*. Claim a task by putting your name in
the Owner column (and assigning yourself on the matching GitHub issue) **before** starting.

## ✅ Done (MVP core)
- Google sign-in, profiles, guilds (create / edit / delete), 2-guild free limit
- Secure join-by-invite-code (`join_guild_by_code` DB function) + invite links
- Live snake/linear draft with realtime updates, pick clock, queue + server auto-pick
- Season catalog from TMDB (posters, release dates), stats from TMDB + OMDb
- Monthly delta scoring, live daily scores, month finalization, standings with ties/byes
- Rosters, Matchups (with top-scoring movies), dashboard totals + live matchups
- How to Play, Privacy, Terms pages; admin tools (catalog load / run job)

## 🔜 Next up
| # | Task | Owner | Notes |
|---|---|---|---|
| 1 | Finish practice-draft test in "Claude Test Guild"; delete test critic `tester@flickspicks.test` + test guild | Tyler (Claude) | Draft room crash fixed in `Fix draft room crash…` commit |
| 2 | Privacy page contact email (replace `[contact email]`) then publish Google OAuth app (Google Cloud → Audience → Publish) | Tyler | Until then only listed test users can sign in |
| 3 | Rotate Supabase secret key; share env values via password manager | Tyler | Keys were pasted in chat during setup |
| 4 | Invite emails via Resend (API key + verified domain) | *unassigned* | Works without it (copyable link) |
| 5 | Persist draft queue across reloads (localStorage per draft) | Grant | branch `grant/draft-queue` |
| 6 | Mobile polish of draft room | *unassigned* | |
| 7 | Move custom domain from old sign-up site to this project | Tyler | Vercel → Domains |
| 8 | Homepage poster hover stats + public movie pages (trailer, cast, summary) | Grant | PR open on `grant/movie-pages`, needs review |

## 💡 Later / ideas
- Waiver wire ("Vault"): swap undrafted movies in-season (`/guilds/[id]/vault` placeholder exists)
- Trades between critics
- Draft actors/directors (`draftable_type` enum already supports it)
- Push/email notifications: "you're on the clock", monthly results
- Season awards (best pick, biggest bust)
