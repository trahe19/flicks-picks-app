# Test Plan — Flicks Picks
_Generated: April 26, 2026_

---

## How to Run (Mock Mode)

Ensure `.env.local` has `NEXT_PUBLIC_USE_MOCK_DATA=true`, then:

```bash
npm run dev
```

App runs at `http://localhost:3000`. No Supabase account needed in mock mode.

---

## 1. Landing Page

| Test | Expected |
|---|---|
| Visit `/` | Landing page renders: hero, feature grid, CTA buttons |
| Click "Get Started" | Redirects to `/login` |
| Click "How it works" | Scrolls to features section |
| Responsive check at 375px | No overflow, stacked layout |

---

## 2. Authentication Flow

_Note: In mock mode, sign-in is bypassed. Test the real flow with `NEXT_PUBLIC_USE_MOCK_DATA=false`._

| Test | Expected |
|---|---|
| Visit `/login` | Card with Google sign-in button renders |
| Click "Continue with Google" | Redirects to Google OAuth |
| Successful OAuth return | Redirected to `/dashboard`, profile created in `profiles` table |
| Visit `/dashboard` unauthenticated (live mode) | Redirected to `/login?next=/dashboard` |
| After sign-in with `?next=` param | Redirected back to the original destination |
| Visit `/login` while authenticated (live mode) | Redirected to `/dashboard` |

---

## 3. Dashboard

| Test | Expected |
|---|---|
| Visit `/dashboard` | Page renders with stats cards and guild list |
| Stats cards show correct data | Guilds: 2, wins/losses from mock standings |
| No guilds state | Empty state with "Create a Guild" CTA |
| "New Guild" button | Links to `/guilds/new` |
| Mock data banner in description | Shows "Mock data mode" |

---

## 4. Guild Flow

### 4.1 Create Guild

| Test | Expected |
|---|---|
| Visit `/guilds/new` | Form renders with all fields |
| Submit with name < 3 chars | Validation error on `name` field |
| Submit with valid data | API call to `POST /api/guilds`, redirected to new guild page |
| Already at 2 guilds | "New Guild" button is disabled |

### 4.2 Guild Page

| Test | Expected |
|---|---|
| Visit `/guilds/mock-guild-1` | Guild overview renders: name, standings, critics, invite form |
| Standings table | Shows 4 critics ordered by wins |
| Guild details card | Season year, format, roster size, invite code visible |
| "View Draft" button | Links to draft page |
| "Matchups" button | Links to matchups page |
| Copy invite code | (manual) Invite code readable in badge |

### 4.3 Invite Form

| Test | Expected |
|---|---|
| Enter invalid email | Validation error shown |
| Enter valid email, submit | `POST /api/invitations` called, success message shown |
| Mock mode | Returns 201 with mock invitation |

---

## 5. Draft Flow

| Test | Expected |
|---|---|
| Visit `/guilds/mock-guild-1/draft` | Draft board renders: status bar, pick history, draft order |
| Pick history shows | 8 existing mock picks listed in reverse order |
| Draft status badge | Shows "completed" for mock-draft-1 |
| Movie search field | Appears only when `isMyTurn = true` |
| `GET /api/movies/search?q=du` | Returns mock movies matching "du" |
| Click movie in search results | Search field clears, pick flow begins |

---

## 6. Roster Page

| Test | Expected |
|---|---|
| Visit `/guilds/mock-guild-1/roster` | 4 roster cards, each with critic name and movies |
| Each movie row | Shows poster (placeholder), title, date, RT score, awards badge |
| Stats visible | RT score, box office, award wins shown where available |

---

## 7. Matchups Page

| Test | Expected |
|---|---|
| Visit `/guilds/mock-guild-1/matchups` | Month picker and matchup cards render |
| Month picker | April and May shown; April highlighted as complete |
| April matchups | 2 matchup cards — both marked "Final" with winner |
| May matchups | 2 matchup cards — both "In Progress" with no scores |
| Standings table | 4 critics with W/L/PF/PA |
| Visit `/matchups` | Redirects to `/guilds/mock-guild-1/matchups` |

---

## 8. Profile Page

| Test | Expected |
|---|---|
| Visit `/profile` | Profile card + edit form + guild list + danger zone |
| Edit form pre-filled | Display name, bio, genre from mock profile |
| Submit with empty name | Validation error |
| Submit with valid data | Form submits, page refreshes with new values |
| Guild list | Shows 2 guilds for mock-user-1 |
| Delete account link | Visible in danger zone (does not fire in mock mode) |

---

## 9. Admin Pages

| Test | Expected |
|---|---|
| Visit `/admin/guilds` | Table of all guilds (2 in mock) |
| Guild row | Name, season, format, status badge, invite code, "View" button |
| "View" button | Links to guild page |
| Visit `/admin/critics` | Table of all critics (4 in mock) |
| Critic row | Avatar, name, bio, genre, guild limit, role badge, joined date |

---

## 10. Invitation Acceptance Flow

| Test | Expected |
|---|---|
| Visit `/invite/abc123def456` | Invitation card shows guild name "The Reel Critics" |
| User is logged in (mock mode skips this) | "Accept Invitation" button shown |
| User is not logged in | "Sign in to Accept" button, links to `/login?next=/invite/...` |
| Accept pressed | Redirected to guild page |
| Invalid / expired token | 404 page |

---

## 11. API Routes

| Endpoint | Test | Expected |
|---|---|---|
| `POST /api/guilds` | Valid payload | 201 with guild object |
| `POST /api/guilds` | Name too short | 422 validation error |
| `POST /api/guilds` | Unauthenticated (live) | 401 |
| `POST /api/invitations` | Valid email + guild | 201 with invitation |
| `POST /api/invitations` | Invalid email | 422 |
| `GET /api/movies/search?q=du` | Query "du" | Array of matching movies |
| `GET /api/movies/search?q=x` | Single char | Empty array |
| `POST /api/movies/enrich` | Mock mode | 200 "Mock mode — enrichment skipped" |
| `POST /api/movies/enrich` | Non-admin (live) | 403 |

---

## 12. Responsive / Cross-Device

| Test | Expected |
|---|---|
| Mobile 375px — all pages | No horizontal overflow; tap targets ≥ 44px |
| Tablet 768px — dashboard | 2-column grid |
| Desktop 1280px — guild page | 3-column layout (2 + 1 sidebar) |
| Navbar at 375px | Film icon + hamburger pattern (or icon-only nav links) |

---

## 13. Dark Theme

| Test | Expected |
|---|---|
| Default theme | Dark mode active (cinema theme) |
| Gold/amber primary color | Visible on badges, stats cards, primary buttons |
| Card backgrounds | Slightly lighter than background (zinc-900 feel) |
| Text contrast | All body text meets WCAG AA on dark background |

---

## 14. Pre-Live Checklist (Live Mode)

Run these manually before switching `NEXT_PUBLIC_USE_MOCK_DATA=false`:

- [ ] All 3 migration files applied in Supabase SQL Editor
- [ ] Google OAuth provider enabled in Supabase Auth
- [ ] `SUPABASE_SERVICE_ROLE_KEY` set to real value
- [ ] `NEXT_PUBLIC_SUPABASE_ANON_KEY` confirmed (not the service role key)
- [ ] `NEXT_PUBLIC_APP_URL` set to production domain
- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] `npm run build` completes successfully
- [ ] Radix UI peer packages installed (`@radix-ui/react-label` etc.)
- [ ] Sign-in → profile auto-created in `profiles` table ✓
- [ ] Create guild → guild_critics row created → roster auto-created ✓
- [ ] Invite email sent via Resend ✓ (or RESEND_API_KEY placeholder acknowledged)
- [ ] Movie enrich route tested with a real TMDB ID
