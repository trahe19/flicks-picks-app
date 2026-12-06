# PROJECT CONTEXT — Flicks Picks

## Product Overview
Flicks Picks is a fantasy-style movie drafting app.

Concept mapping:
- Guild = League
- Critic = Player
- Draft = Fantasy draft (snake, etc.)
	-During a Draft they will build a roster
- Season = April → March (monthly matchups)

Users join guilds, draft movies, and compete based on:
- Box office performance
- Awards (e.g., Oscars)
- Ratings (Rotten Tomatoes, etc.)

Future extensibility:
- Actors
- Directors
- Custom draft types

---

## Core Features (MVP)

### Auth & User
- User signup/login (Google via Supabase)
- Profile management (view/update/delete)
- Limit: 2 guilds per free user

### Guild System
- Create guild
- Invite users (email, existing or new)
- Assign critics to guild
- Guild owner/admin controls

### Draft System
- Configurable draft (snake, future formats)
- Critics build rosters during draft  (this will require supabase real-time updates to allow concurrency)

### Season + Matchups
- Season runs April → March
- Monthly matchups
- Searchable matchup history
- Determine winners per month

### Dashboard
- Guild overview
- Matchups
- Standings

---

## Data Sources

External APIs (read-only enrichment only):
- TMDB → posters, images
- OMDB → metadata
- YouTube → trailers (optional)

Core app data (Supabase):
- Movies
- Guilds
- Critics
- Drafts
- Matchups
- Scores

---

## Data Strategy

- Supabase is the source of truth
- External APIs are NOT core dependencies
- Store normalized, structured data in DB
- Design for extensibility (movies → actors/directors later)

---

## Mock vs Live Data

Controlled by:
NEXT_PUBLIC_USE_MOCK_DATA=true | false

Requirements:
- Mock data in `/src/mocks/data`
- UI must NOT know if data is mock or live
- Use service layer to switch sources

---

## Architecture Expectations (CRITICAL)

- Pages are thin (routing only)
- UI components = presentation only
- No Supabase/API calls inside UI
- All data access goes through services
- Shared layout system (NO duplicate headers/footers)
- Reusable components and styling only
- Server/client separation must be explicit

---

## Key Constraints

- Do NOT duplicate layouts or components
- Do NOT hardcode data in UI
- Do NOT mix styling approaches
- Do NOT tightly couple UI to API shape
- Always prefer reuse over new components

---

## When Unsure

- Reuse existing structure first
- If duplication exists → propose consolidation
- Optimize for long-term scalability, not speed