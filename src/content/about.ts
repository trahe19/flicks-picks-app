/**
 * About page content. Source: Grant's "About Page" Google Doc and the original
 * "Fantasy Film League" Google Sheet (Years 1–3).
 *
 * Lines marked TODO are placeholder ("fluff") copy to rewrite later.
 */

/** The short, personal intro at the top of /about. TODO(grant): make it sound exactly like you. */
export const LETTER = [
  "Hey, we're Tyler, Grant, Josh and Will.",
  "Back in 2023 we were roommates who couldn't leave a movie theater without arguing about which film would win the box office and which one would flop. So we made it a game: an Apple Note, then a Google Sheet, a few punishments and a lot of trash talk.",
  "Three seasons later the sheet got too big to run by hand, so we built FlicksPicks. It's the same game we play with each other, cleaned up so you can play it with your friends.",
];

export const MISSION = "To create a community of competitive film fans to enrich the movie experience.";

export const STORY: Array<{ heading: string; body: string }> = [
  {
    heading: "It started with roommates",
    // TODO(grant): rewrite in your own voice; add the year and school
    body:
      "FlicksPicks began as college roommates who bonded over a love of quality film. Every trip to the theater turned into a debate: which movie would win the box office, which one would flop, and who called it first.",
  },
  {
    heading: "A spreadsheet, a few punishments, a lot of trash talk",
    // TODO(grant): add a favorite punishment or reward story
    body:
      "We wanted more engagement with the movies coming out, so we turned it into a game. Picks lived in Apple Notes and a Google Sheet. The rules grew every season: budgets, 30-day box office, penalties for swaps, bonuses for nailing opening weekend, and fun punishments for whoever finished last.",
  },
  {
    heading: "Now it's yours",
    // TODO(grant): tighten once the public launch date is set
    body:
      "After three seasons of running it by hand, we built FlicksPicks to make the process easier for us and to share it with everyone who loves movies as much as we do. Draft a slate, set your lineup each month, and find out who really has the best taste in your group.",
  },
];

export type Critic = {
  name: string;
  role: string;
  initials: string;
  // TODO(grant): add photos under /public/about/ and set photo: "/about/tyler.jpg"
  photo?: string;
  blurb: string;
  badge?: string;
};

export const OG_CRITICS: Critic[] = [
  {
    name: "Tyler Rahe", role: "Co-founder & CEO", initials: "TR",
    blurb: "Builds the platform. Still waiting on his Spider-Verse sequel to release.", // TODO(grant)
  },
  {
    name: "Grant Geyer", role: "Co-founder & COO", initials: "GG", badge: "2025 champion",
    blurb: "Runs operations. Drafted the most profitable movie of 2023 and 2024.", // TODO(grant)
  },
  {
    name: "Josh Frueh", role: "Co-founder & CMO", initials: "JF", badge: "2024 champion",
    blurb: "Runs marketing. Went from last place in Year 1 to champion in Year 2.", // TODO(grant)
  },
  {
    name: "Will Rahe", role: "Co-founder & CPO", initials: "WR", badge: "Season 1 champion",
    blurb: "Runs product. Won the very first season with Spider-Verse and Oppenheimer.", // TODO(grant)
  },
];

export const THANKS = ["Taylor Alexander", "Michelle Alexander", "Doug Geyer", "Lindsay Rahe", "Kobe Kowel"];

/** From the "Hall of Fame" tab of the original sheet ($M of profit). */
export const HALL_OF_FAME: Array<{
  season: string;
  champion: string;
  score: string;
  last: string;
  lastScore: string;
  bestMovie: string;
  bestProfit: string;
  bust: string;
  bustLoss: string;
}> = [
  {
    season: "2023", champion: "Will Rahe", score: "$529M", last: "Josh Frueh", lastScore: "−$363M",
    bestMovie: "The Super Mario Bros. Movie (Grant)", bestProfit: "$400M",
    bust: "Fast X (Josh)", bustLoss: "−$195M",
  },
  {
    season: "2024", champion: "Josh Frueh", score: "$364M", last: "Will Rahe", lastScore: "$121M",
    bestMovie: "Deadpool & Wolverine (Grant)", bestProfit: "$372M",
    bust: "Red One (Will)", bustLoss: "−$159M",
  },
  {
    season: "2025", champion: "Grant Geyer", score: "$749M", last: "Josh Frueh", lastScore: "−$155M",
    bestMovie: "Lilo & Stitch (Will)", bestProfit: "$284M",
    bust: "Mickey 17 (Josh)", bustLoss: "−$73M",
  },
];

/** Year 1 rosters, straight from the original sheet. */
export const YEAR_ONE: Array<{ critic: string; movies: string[]; score: string }> = [
  { critic: "Will", movies: ["Spider-Man: Across the Spider-Verse", "Oppenheimer", "Guardians of the Galaxy Vol. 3", "TMNT: Mutant Mayhem", "John Wick: Chapter 4"], score: "$529M" },
  { critic: "Grant", movies: ["The Super Mario Bros. Movie", "Dune: Part Two", "Creed III", "Air", "The Little Mermaid"], score: "$458M" },
  { critic: "Tyler", movies: ["Wonka", "Barbie", "Transformers: Rise of the Beasts", "Beau Is Afraid", "Big George Foreman"], score: "$3M" },
  { critic: "Josh", movies: ["Mission: Impossible – Dead Reckoning", "Indiana Jones and the Dial of Destiny", "Hunger Games: Songbirds & Snakes", "Fast X", "Evil Dead Rise"], score: "−$363M" },
];

/** A few of the original house rules (the "Official Rules" tab). */
export const HOUSE_RULES = [
  "Score = 30-day domestic box office minus production budget.",
  "Draft order is set by a movie trivia quiz. Most right answers picks first.",
  "No researching projected profits or budgets before the draft.",
  "Closest opening-weekend prediction for your first pick earns a $50M bonus.",
  "Budget under $20M? 1.5× profit.",
  "IMDb above 8.2 earns $25M.",
  "Swap in your sixth man for a $20M penalty. A second swap costs $40M.",
  "One trade per year, deadline August 1.",
];

/** "Before the app": how the league was run by hand. Images live in /public/about/. */
export const ARCHIVE: Array<{ src: string; alt: string; caption: string; width: number; height: number }> = [
  { src: "/about/og-notes.jpg", width: 1106, height: 1242, alt: "Apple Notes page titled OG movie draft with each critic's picks, budgets and revenue",
    caption: "Where it began: picks, budgets and running totals in a shared Apple Note." },
  { src: "/about/og-sheet-2023.jpg", width: 1600, height: 797, alt: "Year 1 Google Sheet with each critic's five movies, budgets, 30-day revenue and profit",
    caption: "Year 1 (2023): the move to a Google Sheet. Will takes the first title at +$529M." },
  { src: "/about/og-sheet-2024.jpg", width: 1600, height: 962, alt: "Year 2 Google Sheet adding a sixth man and swap penalties",
    caption: "Year 2 (2024): sixth men and swap penalties arrive. Josh goes from last to first." },
  { src: "/about/og-sheet-2025.jpg", width: 1600, height: 1213, alt: "Year 3 Google Sheet with opening-weekend predictions and a log of roster moves",
    caption: "Year 3 (2025): opening-weekend bets, a transaction log and a lot of red cells." },
];

export const CELEBRATION = {
  src: "/about/celebration-2025.jpg", width: 768, height: 1024,
  alt: "Three of the founders celebrating, one held up sideways by the other two in front of a balloon wall",
  // TODO(grant): confirm the event and who's pictured
  caption: "Celebrating the 2025 season.",
};
