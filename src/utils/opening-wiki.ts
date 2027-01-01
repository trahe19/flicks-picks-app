/**
 * Reads a movie's domestic (US and Canada) opening weekend from its Wikipedia article's "Box office"
 * section. Strict on purpose: only phrasings that state the opening outright count ("went on to debut
 * to $56 million", "made $20 million from 2,658 theaters in its opening weekend"), never projections,
 * single days, or worldwide, overseas or other-country figures. Anything less clear returns null and
 * the call waits for an admin's number. Calls score on the WIDE release: for a movie that opened in
 * limited release first, only its expansion weekend counts, and if that isn't stated clearly the call
 * waits. Pure.
 */
const MONEY = String.raw`\$\s?(\d+(?:\.\d+)?)\s*(million|billion)`;
const PATTERNS = [
  // "debuted to $56 million", "went on to debut to $48 million", "opened to $20 million"
  new RegExp(String.raw`(?:debut(?:ed|ing)?|open(?:ed|ing)?)\s+(?:to|with|at)\s+(?:an?\s+)?(?:estimated\s+)?${MONEY}`, "i"),
  // "made/grossed/earned $20 million (from 2,658 theaters) in/over/during its opening weekend"
  new RegExp(String.raw`(?:made|grossed|earned|took in|collected)\s+${MONEY}(?:\s+from\s+[\d,]+\s+theat(?:er|re)s)?\s+(?:in|over|during|across)\s+(?:its|the)\s+(?:three-day\s+)?opening\s+weekend`, "i"),
];
// Sentences about projections or other markets don't count at all…
const NOT_DOMESTIC = /project|expect|forecast|tracking|predict|worldwide|global|international|overseas|other territories|other countries|china|chinese|japan|korea|united kingdom|\buk\b|india|mexico|france|germany|australia/i;
// …and within a sentence, the parts about single days, previews or longer holiday frames don't.
const NOT_WEEKEND = /first day|opening day|on (?:its )?(?:friday|saturday|sunday|thursday)|previews|five-day|four-day|six-day|second weekend|third weekend/i;

export function parseOpeningWeekend(wikitext: string): number | null {
  const start = wikitext.search(/==\s*Box office\s*==/i);
  if (start < 0) return null;
  const rest = wikitext.slice(start + 5);
  const end = rest.search(/\n==[^=]/);
  const section = (end >= 0 ? rest.slice(0, end) : rest)
    .replace(/<ref[^>]*\/>/g, "")
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{\s*nbsp\s*\}\}|&nbsp;/gi, " ")
    .replace(/\[\[[^\]|]*\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[([^\]]+)\]\]/g, "$1");
  const sentences = section.split(/(?<=[.!?])\s+/);
  // Opened small first (a "platform" release)? Then only the wide expansion's weekend counts.
  if (/limited release|limited theatrical|platform release|in (?:four|five|six|seven|\d) theat(?:er|re)s/i.test(section)) {
    for (const sentence of sentences) {
      if (NOT_DOMESTIC.test(sentence) || !/expan|went wide|wide release|nationwide/i.test(sentence)) continue;
      const m = sentence.match(new RegExp(String.raw`(?:made|grossed|earned|took in|added)\s+${MONEY}`, "i"));
      if (!m) continue;
      const usd = Number(m[1]) * (m[2].toLowerCase() === "billion" ? 1e9 : 1e6);
      if (usd >= 100_000 && usd < 1e9) return Math.round(usd);
    }
    return null;
  }
  for (const sentence of sentences) {
    if (NOT_DOMESTIC.test(sentence)) continue;
    for (const clause of sentence.split(/[,;]\s+|\s*\(|\s+(?:and|but)\s+(?=went|then|debut|open)/i)) {
      if (NOT_WEEKEND.test(clause)) continue;
      for (const re of PATTERNS) {
        const m = clause.match(re);
        if (!m) continue;
        const usd = Number(m[1]) * (m[2].toLowerCase() === "billion" ? 1e9 : 1e6);
        if (usd >= 100_000 && usd < 1e9) return Math.round(usd);
      }
    }
  }
  return null;
}
