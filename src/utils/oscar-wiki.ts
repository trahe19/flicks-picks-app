/**
 * Reads the nominees (and, once announced, the winners) from a Wikipedia "Nth Academy Awards" page.
 * Wikipedia lists the nominees the morning they're announced and marks each winner within a minute
 * or two of it being read out, which is what makes the Oscar Ballot score live on the night.
 * Pure: give it the page's wikitext.
 */

export interface WikiNominee {
  /** The film's title as the page shows it. */
  film: string;
  /** The person, for the acting and directing categories. */
  person: string | null;
  won: boolean;
}

/** Wikipedia's category name → ours (the categories the ballot and the guild playoffs use). */
const CATEGORY_MAP: Record<string, string> = {
  "best picture": "Best Picture",
  "best director": "Director",
  "best actor": "Actor",
  "best actress": "Actress",
  "best supporting actor": "Supporting Actor",
  "best supporting actress": "Supporting Actress",
  "best original screenplay": "Original Screenplay",
  "best adapted screenplay": "Adapted Screenplay",
  "best animated feature": "Animated Feature",
  "best cinematography": "Cinematography",
  "best film editing": "Film Editing",
  "best production design": "Production Design",
  "best costume design": "Costume Design",
  "best makeup and hairstyling": "Makeup and Hairstyling",
  "best original score": "Original Score",
  "best original song": "Original Song",
  "best sound": "Sound",
  "best visual effects": "Visual Effects",
  "best casting": "Casting",
  // The official names some pages use (or link to).
  "best directing": "Director",
  "best actor in a leading role": "Actor",
  "best actress in a leading role": "Actress",
  "best actor in a supporting role": "Supporting Actor",
  "best actress in a supporting role": "Supporting Actress",
  "best writing (original screenplay)": "Original Screenplay",
  "best writing (adapted screenplay)": "Adapted Screenplay",
  "best animated feature film": "Animated Feature",
  "best music (original score)": "Original Score",
  "best music (original song)": "Original Song",
  "best achievement in casting": "Casting",
};
const PERSON_CATEGORIES = new Set(["Director", "Actor", "Actress", "Supporting Actor", "Supporting Actress"]);

/** The visible text of a [[link]] or [[link|text]]. */
const linkText = (s: string) => {
  const inner = s.replace(/^\[\[|\]\]$/g, "");
  const bar = inner.indexOf("|");
  return (bar >= 0 ? inner.slice(bar + 1) : inner).trim();
};

function categoryOf(header: string): string | null {
  const m = header.match(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/);
  // The link's page ("Academy Award for Best Director") is steadier than its label ("Best Directing").
  if (m) {
    const target = m[1].replace(/^Academy Awards? for /i, "").trim().toLowerCase();
    const byTarget = CATEGORY_MAP[target] ?? CATEGORY_MAP[`best ${target}`] ?? (target === "achievement in casting" ? "Casting" : undefined);
    if (byTarget) return byTarget;
    if (m[2]) return CATEGORY_MAP[m[2].replace(/'{2,3}/g, "").trim().toLowerCase()] ?? null;
  }
  return CATEGORY_MAP[header.replace(/^[!|;]\s*(?:[^|]*\|)?/, "").replace(/'{2,3}/g, "").trim().toLowerCase()] ?? null;
}

function parseNominee(line: string, category: string): WikiNominee | null {
  const won = /'''/.test(line) || /double[- ]dagger|‡/i.test(line);
  // The film: the first italic link (''[[...]]''), which also catches '''''[[...]]''''' for a winner.
  // (Exactly two apostrophes, or five for bold italic: three alone is a bold name, not a film.)
  // A film named again without a link is plain italics: ''One Battle After Another''.
  const film = line.match(/(?<!')(?:'{5}|'{2})(?!')\s*(?:\[\[[^\]]+\]\]|[^'\[\]]+?'')/);
  if (!film) return null;
  const filmTitle = film[0].includes("[[") ? linkText(film[0].replace(/^'+\s*/, "")) : film[0].replace(/'/g, "").trim();
  let person: string | null = null;
  if (PERSON_CATEGORIES.has(category)) {
    const before = line.slice(0, line.indexOf(film[0]));
    const p = before.match(/\[\[[^\]]+\]\]/);
    if (p) person = linkText(p[0]);
    if (!person) return null;
  }
  return { film: filmTitle, person, won };
}

/** Category (our name) → its nominees, from the page's "Winners and nominees" table. */
export function parseOscarWikitext(wikitext: string): Map<string, WikiNominee[]> {
  const out = new Map<string, WikiNominee[]>();
  const start = wikitext.search(/==\s*Winners and nominees\s*==/i);
  const text = start >= 0 ? wikitext.slice(start) : wikitext;
  const tableEnd = text.indexOf("\n|}");
  const table = tableEnd >= 0 ? text.slice(0, tableEnd) : text;

  // Two layouts: older pages name each pair of categories in "!" header rows, then one "|" cell per
  // category; newer ones open each "|" cell with the category's name ({{Award category|…|[[…|Best Picture]]}}).
  let headers: Array<string | null> = [];
  let cell = -1;
  let current: string | null = null;
  for (const raw of table.split("\n")) {
    const line = raw.trim();
    if (line.startsWith("|-") || line.startsWith("{|")) continue;
    if (line.startsWith("!")) {
      if (cell >= 0) {
        headers = [];
        cell = -1;
      }
      headers.push(categoryOf(line));
      continue;
    }
    if (line.startsWith("|") && !line.startsWith("|}")) {
      const named = /\[\[|Award category/i.test(line) ? categoryOf(line) : null;
      if (named || /Award category/i.test(line)) current = named;
      else current = headers[++cell] ?? null;
      continue;
    }
    if (line.startsWith("*") && current) {
      const n = parseNominee(line.replace(/^\*+\s*/, ""), current);
      if (n) out.set(current, [...(out.get(current) ?? []), n]);
    }
  }
  return out;
}

/** The Wikipedia page for a season's Oscars (the 2025 season's are the 98th, in March 2026). */
export function oscarPageTitle(season: number): string {
  const n = season - 1927;
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}_Academy_Awards`;
}
