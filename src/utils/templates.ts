/**
 * Post templates: tier lists, top 10s and more. Each is rows of movies; the template sets the rows'
 * names and colors. Shared by the editor, the Lobby card and the server check.
 */
export type TemplateKind = "tier" | "top10" | "overunder" | "starter" | "watchnext";

export interface ListMovie {
  id: string;
  title: string;
  year: string | null;
  poster: string | null;
}
export interface ListRow {
  label: string;
  movies: ListMovie[];
}
export interface ListPostData {
  template: TemplateKind;
  title: string;
  rows: ListRow[];
}

export interface TemplateDef {
  kind: TemplateKind;
  name: string;
  blurb: string;
  /** Suggested titles to start from. */
  ideas: string[];
  rows: Array<{ label: string; color: string; sub?: string }>;
  /** Most movies per row. */
  perRow: number;
  /** Rows shown as a numbered ranking instead of labeled rows. */
  ranked?: boolean;
}

export const TEMPLATES: TemplateDef[] = [
  {
    kind: "tier",
    name: "Tier list",
    blurb: "Rank any set of movies from S to F.",
    ideas: ["Marvel movies", "Pixar movies", "Christopher Nolan movies", "Best Picture winners", "Horror franchises", "Star Wars movies", "2025 movies"],
    rows: [
      { label: "S", color: "#ff5c7a" },
      { label: "A", color: "#ff9f43" },
      { label: "B", color: "#ffd23f" },
      { label: "C", color: "#7bd88f" },
      { label: "D", color: "#4cc9f0" },
      { label: "F", color: "#9b8cff" },
    ],
    perRow: 12,
  },
  {
    kind: "top10",
    name: "Top 10",
    blurb: "Your 10 best, in order.",
    ideas: ["My top 10 movies ever", "Top 10 comfort movies", "Top 10 movie endings", "Top 10 rewatchable movies", "Top 10 movies of the 2010s"],
    rows: [{ label: "Top 10", color: "#f5b942" }],
    perRow: 10,
    ranked: true,
  },
  {
    kind: "overunder",
    name: "Overrated vs underrated",
    blurb: "Pick a side for each movie.",
    ideas: ["Overrated vs underrated", "Hot takes", "Critics vs me"],
    rows: [
      { label: "Overrated", color: "#ff5c5c", sub: "Not as good as everyone says" },
      { label: "Underrated", color: "#7bd88f", sub: "Deserves way more love" },
    ],
    perRow: 6,
  },
  {
    kind: "starter",
    name: "Movie starter pack",
    blurb: "The movies that make someone a fan of something.",
    ideas: ["Horror starter pack", "Sci-fi starter pack", "Rom-com starter pack", "Anime-curious starter pack", "Film bro starter pack"],
    rows: [{ label: "Start here", color: "#4cc9f0" }],
    perRow: 9,
  },
  {
    kind: "watchnext",
    name: "Seen it / Want to see it",
    blurb: "What you've watched and what's next.",
    ideas: ["This year's movies", "Oscar contenders", "Summer blockbusters"],
    rows: [
      { label: "Seen it", color: "#7bd88f" },
      { label: "Want to see it", color: "#f5b942" },
    ],
    perRow: 8,
  },
];

export const templateDef = (k: string): TemplateDef | undefined => TEMPLATES.find((t) => t.kind === k);

// ── List of the week: one prompt everyone answers, changing every Monday ─────────
const WEEKLY: Array<{ template: TemplateKind; title: string }> = [
  { template: "tier", title: "Every Marvel movie, ranked" },
  { template: "top10", title: "Your top 10 movies of all time" },
  { template: "overunder", title: "Most overrated vs most underrated" },
  { template: "tier", title: "Pixar movies tier list" },
  { template: "starter", title: "Horror starter pack" },
  { template: "tier", title: "Christopher Nolan, ranked" },
  { template: "top10", title: "Top 10 movie endings" },
  { template: "tier", title: "Star Wars movies tier list" },
  { template: "overunder", title: "Best Picture winners: deserved or not?" },
  { template: "top10", title: "Top 10 comfort movies" },
  { template: "tier", title: "Every Harry Potter movie" },
  { template: "starter", title: "Sci-fi starter pack" },
  { template: "tier", title: "Animated movies tier list" },
  { template: "top10", title: "Top 10 movie villains (by movie)" },
  { template: "tier", title: "Quentin Tarantino, ranked" },
  { template: "watchnext", title: "This year's big releases" },
  { template: "tier", title: "Rom-coms tier list" },
  { template: "top10", title: "Top 10 rewatchable movies" },
  { template: "overunder", title: "Overrated vs underrated sequels" },
  { template: "tier", title: "DC movies tier list" },
  { template: "starter", title: "Movie-night-with-friends starter pack" },
  { template: "tier", title: "Disney animated classics" },
  { template: "top10", title: "Top 10 movies of the 2010s" },
  { template: "tier", title: "Horror franchises tier list" },
  { template: "top10", title: "Top 10 movie soundtracks (by movie)" },
  { template: "tier", title: "Steven Spielberg, ranked" },
  { template: "overunder", title: "Overrated vs underrated 90s movies" },
  { template: "starter", title: "Film-bro starter pack" },
  { template: "tier", title: "Fast & Furious movies, ranked" },
  { template: "top10", title: "Top 10 movies that made you cry" },
  { template: "tier", title: "James Bond movies tier list" },
  { template: "watchnext", title: "Oscar season: seen it or not?" },
  { template: "tier", title: "Sports movies tier list" },
  { template: "top10", title: "Top 10 movies of the 2000s" },
  { template: "tier", title: "Martin Scorsese, ranked" },
  { template: "starter", title: "Action movie starter pack" },
  { template: "overunder", title: "Overrated vs underrated Pixar" },
  { template: "tier", title: "Mission: Impossible movies, ranked" },
  { template: "top10", title: "Top 10 movie fight scenes (by movie)" },
  { template: "tier", title: "Coming-of-age movies tier list" },
  { template: "top10", title: "Top 10 funniest movies" },
  { template: "tier", title: "Jurassic Park & World, ranked" },
  { template: "starter", title: "Rom-com starter pack" },
  { template: "tier", title: "Batman movies tier list" },
  { template: "overunder", title: "Overrated vs underrated horror" },
  { template: "top10", title: "Top 10 movies from before you were born" },
  { template: "tier", title: "Spider-Man movies, ranked" },
  { template: "tier", title: "Christmas movies tier list" },
  { template: "top10", title: "Top 10 movies of the year" },
  { template: "watchnext", title: "Summer blockbusters: seen it or want to?" },
  { template: "tier", title: "Denis Villeneuve, ranked" },
  { template: "starter", title: "Animated movies for grown-ups starter pack" },
];

/** Monday-to-Sunday week number (UTC), used to rotate the list of the week. */
export function weekIndex(d = new Date()): number {
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
  return Math.floor(monday.getTime() / (7 * 86_400_000));
}

/** This week's prompt and the Monday it started (UTC). */
export function listOfTheWeek(d = new Date()): { template: TemplateKind; title: string; since: string } {
  const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
  return { ...WEEKLY[weekIndex(d) % WEEKLY.length], since: monday.toISOString() };
}

export const weeklyHref = (p: { template: TemplateKind; title: string }) => `/make?t=${p.template}&title=${encodeURIComponent(p.title)}`;
