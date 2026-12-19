/**
 * FlicksPicks crew articles & reviews (written by us). Newest first.
 * These are pinned above outside headlines on /news and get their own page at /news/[slug].
 * TODO(grant): replace the placeholder pieces with real ones.
 */
export interface EditorialPost {
  slug: string;
  kind: "Review" | "Draft Guide" | "Column";
  title: string;
  dek: string;
  author: string;
  date: string; // YYYY-MM-DD
  /** Our score out of 10, for reviews. */
  score?: number;
  movieTitle?: string;
  body: string[];
}

export const EDITORIAL: EditorialPost[] = [
  {
    slug: "how-to-draft-your-first-season",
    kind: "Draft Guide",
    title: "Your first draft: five rules we learned the hard way",
    dek: "Three seasons of spreadsheets, one lesson each. Read this before your clock starts.",
    author: "Grant Geyer",
    date: "2026-12-18",
    body: [
      "Placeholder guide. Swap in your own voice.",
      "1. Cover every month. A month with no movie of yours releasing scores zero, and zeros lose matchups.",
      "2. Cheap horror is gold. Profit is scored on how many times a movie earns back its budget, so a $10M horror hit can outscore a $250M superhero movie.",
      "3. Watch the release calendar. Delays are injuries. A movie that slides out of the season scores nothing.",
      "4. Don't overpay for hype. The most anticipated movie isn't always the most profitable.",
      "5. Save Vault Bucks for summer. The best free agents show up when release dates shuffle.",
    ],
  },
  {
    slug: "crew-review-template",
    kind: "Review",
    title: "Crew review: what a FlicksPicks review looks like",
    dek: "Quick take, our score, and the fantasy angle: should you draft it, bench it or fade it?",
    author: "The FlicksPicks crew",
    date: "2026-12-17",
    score: 8.4,
    movieTitle: "Sample Movie",
    body: [
      "Placeholder review. Each crew review gives a quick take, a score out of 10, and a fantasy verdict.",
      "The take: two or three sentences on what worked and what didn't.",
      "Fantasy verdict: Start it in its release month, it should outperform its budget.",
    ],
  },
];

export function getEditorial(slug: string): EditorialPost | undefined {
  return EDITORIAL.find((p) => p.slug === slug);
}
