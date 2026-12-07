# Flicks Picks

Fantasy football, but you draft movies. Start a guild, draft this season's releases,
and win monthly head-to-head matchups on box office, reviews, and awards.

**Live:** https://flicks-picks-app.vercel.app · **Rules:** `/how-to-play`

## Working on this repo
Start with **[CLAUDE.md](CLAUDE.md)** (project guide + how we collaborate), then
**[docs/ROADMAP.md](docs/ROADMAP.md)** and **[docs/AI_HANDOFF.md](docs/AI_HANDOFF.md)**.

```bash
npm install
cp .env.example .env.local   # fill in values (shared privately)
npm run dev                  # http://localhost:3000
```

Movie data provided by [TMDB](https://www.themoviedb.org) and [OMDb](https://www.omdbapi.com).
This product uses the TMDB API but is not endorsed or certified by TMDB.
