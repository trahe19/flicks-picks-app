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
      "1. Cover every month. A month with no movie of yours releasing scores zero, and zeros lose matchups.",
      "2. Cheap horror is gold. Profit is scored on how many times a movie earns back its budget, so a $10M horror hit can outscore a $250M superhero movie.",
      "3. Watch the release calendar. Delays are injuries. A movie that slides out of the season scores nothing.",
      "4. Don't overpay for hype. The most anticipated movie isn't always the most profitable.",
      "5. Save Vault Bucks for summer. The best free agents show up when release dates shuffle.",
    ],
  },
];

export function getEditorial(slug: string): EditorialPost | undefined {
  return EDITORIAL.find((p) => p.slug === slug);
}
