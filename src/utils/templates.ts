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
