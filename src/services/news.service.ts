import { USE_MOCK_SUPPORTING_DATA } from "@/lib/flags";
import { getUpcomingPosterMovies } from "./movie.service";
import mockNews from "@/mocks/data/news.json";
import type { Movie } from "@/types";

/**
 * Movie & celebrity news for /news, from the trades' public RSS feeds.
 *
 * - Server-side only; each feed is cached for 30 minutes by Next's fetch cache.
 * - We show the headline, a short excerpt (≤ 180 chars), the outlet and a link
 *   out to the full article — never the article itself.
 * - If every feed fails (or in mock mode) the page falls back to placeholder
 *   items in src/mocks/data/news.json, so it never renders empty.
 */

export type NewsCategory = "Indie" | "Box Office" | "Awards" | "Casting" | "Trailers" | "Celebs" | "Industry";

export interface NewsItem {
  id: string;
  title: string;
  url: string;
  source: string;
  publishedAt: string | null;
  excerpt: string;
  imageUrl: string | null;
  category: NewsCategory;
  /** Upcoming catalog movie the headline mentions — the "fantasy impact" link. */
  movie?: { id: string; title: string; posterUrl: string | null };
}

const FEEDS: Array<{ source: string; url: string; defaultCategory: NewsCategory }> = [
  { source: "Variety", url: "https://variety.com/feed/", defaultCategory: "Industry" },
  { source: "Deadline", url: "https://deadline.com/feed/", defaultCategory: "Industry" },
  { source: "The Hollywood Reporter", url: "https://www.hollywoodreporter.com/feed/", defaultCategory: "Industry" },
  { source: "IndieWire", url: "https://www.indiewire.com/feed/", defaultCategory: "Industry" },
  { source: "E! News", url: "https://www.eonline.com/syndication/feeds/rssfeeds/topstories.xml", defaultCategory: "Celebs" },
];

const CATEGORY_RULES: Array<{ category: NewsCategory; pattern: RegExp }> = [
  // Small movies and new voices first: we want to spotlight the little guys.
  { category: "Indie", pattern: /\bindie\b|independent film|\ba24\b|\bneon\b|searchlight|focus features|blumhouse|\bmubi\b|bleecker street|angel studios|sundance|\bsxsw\b|tribeca|micro-?budget|low-?budget|first[- ]time director|feature debut|directorial debut/i },
  { category: "Box Office", pattern: /box office|opening weekend|grosse?s?\b|ticket sales|debut[s]? (to|with) \$/i },
  { category: "Awards", pattern: /oscar|academy award|golden globe|nominat|awards? (race|season)|bafta|sag award|critics choice/i },
  { category: "Trailers", pattern: /trailer|teaser|first look|sneak peek|clip/i },
  { category: "Casting", pattern: /\bcast\b|casting|joins|to star|set to star|in talks|boards|tapped to/i },
];

const EXCERPT_MAX = 180;
const ITEMS_PER_FEED = 15;

/* ── tiny RSS parser (no dependency) ─────────────────────────────────────── */

function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&");
}

function stripCdata(s: string): string {
  return s.replace(/^\s*<!\[CDATA\[/, "").replace(/\]\]>\s*$/, "");
}

function tag(xml: string, name: string): string | null {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? stripCdata(m[1]).trim() : null;
}

function attr(xml: string, tagName: string, attrName: string): string | null {
  const m = xml.match(new RegExp(`<${tagName}\\b[^>]*\\b${attrName}=["']([^"']+)["']`, "i"));
  return m ? decodeEntities(m[1]) : null;
}

function plainText(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function excerptOf(text: string): string {
  if (text.length <= EXCERPT_MAX) return text;
  const cut = text.slice(0, EXCERPT_MAX);
  return cut.slice(0, cut.lastIndexOf(" ")).replace(/[,.;:\s]+$/, "") + "…";
}

function safeHttpUrl(u: string | null): string | null {
  if (!u) return null;
  try {
    const parsed = new URL(u);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Blockbuster franchises never get the Indie tag, even if a festival or A24 is mentioned. */
const BIG_FRANCHISE = /dune|jumanji|avengers|marvel|spider-?man|batman|superman|star wars|jurassic|avatar|mission: impossible|disney|pixar/i;

function categorize(title: string, fallback: NewsCategory): NewsCategory {
  const rules = BIG_FRANCHISE.test(title) ? CATEGORY_RULES.filter((r) => r.category !== "Indie") : CATEGORY_RULES;
  return rules.find((r) => r.pattern.test(title))?.category ?? fallback;
}

export function parseRss(xml: string, source: string, defaultCategory: NewsCategory): NewsItem[] {
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, ITEMS_PER_FEED).flatMap((raw) => {
    const title = plainText(tag(raw, "title") ?? "");
    const url = safeHttpUrl(decodeEntities(tag(raw, "link") ?? ""));
    if (!title || !url) return [];
    const description = tag(raw, "description") ?? "";
    const content = tag(raw, "content:encoded") ?? "";
    const image =
      attr(raw, "media:content", "url") ??
      attr(raw, "media:thumbnail", "url") ??
      attr(raw, "enclosure", "url") ??
      attr(description + content, "img", "src");
    const pub = tag(raw, "pubDate");
    return [{
      id: url,
      title,
      url,
      source,
      publishedAt: pub && !Number.isNaN(Date.parse(pub)) ? new Date(pub).toISOString() : null,
      excerpt: excerptOf(plainText(description)),
      imageUrl: safeHttpUrl(image),
      category: categorize(title, defaultCategory),
    }];
  });
}

async function fetchFeed(feed: (typeof FEEDS)[number]): Promise<NewsItem[]> {
  try {
    const res = await fetch(feed.url, {
      next: { revalidate: 1800 },
      headers: { "User-Agent": "FlicksPicks/1.0 (+https://flicks-picks-app.vercel.app)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    return parseRss(await res.text(), feed.source, feed.defaultCategory);
  } catch {
    return [];
  }
}

/** Link headlines to upcoming draftable movies they mention (longest title first, so "Dune: Part Three" beats "Dune"). */
function attachMovies(items: NewsItem[], movies: Movie[]): NewsItem[] {
  const candidates = movies
    .map((m) => ({ m, key: m.title.toLowerCase().replace(/[:\-–—]/g, " ").replace(/\s+/g, " ").trim() }))
    .filter((c) => c.key.length >= 4)
    .sort((a, b) => b.key.length - a.key.length);
  return items.map((item) => {
    const hay = item.title.toLowerCase().replace(/[:\-–—'’"]/g, " ").replace(/\s+/g, " ");
    const hit = candidates.find((c) => new RegExp(`\\b${c.key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(hay));
    return hit ? { ...item, movie: { id: hit.m.id, title: hit.m.title, posterUrl: hit.m.poster_url } } : item;
  });
}

export interface NewsFeed {
  items: NewsItem[];
  isPlaceholder: boolean;
  sources: string[];
}

export async function getNews(): Promise<NewsFeed> {
  if (USE_MOCK_SUPPORTING_DATA) {
    return { items: mockNews as NewsItem[], isPlaceholder: true, sources: [] };
  }
  const [results, movies] = await Promise.all([
    Promise.all(FEEDS.map(fetchFeed)),
    getUpcomingPosterMovies(60).catch(() => [] as Movie[]),
  ]);
  const seen = new Set<string>();
  const items = results
    .flat()
    .filter((i) => (seen.has(i.url) ? false : (seen.add(i.url), true)))
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
  if (items.length === 0) {
    return { items: mockNews as NewsItem[], isPlaceholder: true, sources: [] };
  }
  return {
    items: attachMovies(items, movies),
    isPlaceholder: false,
    sources: FEEDS.filter((_, i) => results[i].length > 0).map((f) => f.source),
  };
}
