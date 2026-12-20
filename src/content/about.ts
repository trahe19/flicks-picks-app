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
  "Draft order is set by a movie trivia quiz: 30 seconds per question, write it down, read answers aloud. Most right picks first.",
  "No researching projected profits or budgets before the draft.",
  "Everyone predicts opening weekend for their first pick. Closest earns $50M.",
  "Budget under $20M? 1.5× profit.",
  "IMDb above 8.2 earns $25M.",
  "If a movie doesn't release, your sixth man steps in for a $20M penalty. If the sixth man doesn't release either, it's $40M.",
  "Swap a movie for your sixth man for $20M. A second swap costs $40M.",
  "One waiver add/drop per year, for the sixth man only, before the new movie releases.",
  "One trade per year, deadline August 1. Always keep five movies starting.",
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

/**
 * Every OG season, pick by pick, from our old Google Sheet. Profit = 30-day domestic
 * box office minus budget, in $M. `final` is the score as recorded (after penalties
 * and bonuses). `note` explains anything odd.
 */
export interface OgPick { movie: string; profit: number | null; note?: string }
export interface OgTeam { critic: string; picks: OgPick[]; final: number; extras?: string }
export interface OgSeason { year: number; label: string; summary: string; champion: string; teams: OgTeam[] }

export const OG_SEASONS: OgSeason[] = [
  {
    year: 2025,
    label: "Year 3",
    summary: "Opening-weekend bets, a transaction log, and Tyler losing $100M to movies that never came out.",
    champion: "Grant",
    teams: [
      { critic: "Grant", final: 749, extras: "+$50M opening-weekend bonus, −$20M swap",
        picks: [{ movie: "Wicked: For Good", profit: 156 }, { movie: "Superman", profit: 104 }, { movie: "A Minecraft Movie", profit: 244 }, { movie: "Five Nights at Freddy's 2", profit: 89, note: "swapped in for 28 Years Later" }, { movie: "Sinners", profit: 146 }] },
      { critic: "Will", final: 170, extras: "−$20M penalty",
        picks: [{ movie: "Elio", profit: -82 }, { movie: "Dog Man", profit: 43 }, { movie: "Lilo & Stitch", profit: 284 }, { movie: "Jurassic World Rebirth", profit: 44 }, { movie: "Karate Kid: Legends", profit: -99 }] },
      { critic: "Tyler", final: 326, extras: "−$100M in penalties",
        picks: [{ movie: "Avatar: Fire and Ash", profit: 92 }, { movie: "Zootopia 2", profit: 158 }, { movie: "The Conjuring: Last Rites", profit: 118 }, { movie: "Fantastic Four: First Steps", profit: 58 }, { movie: "Michael", profit: null, note: "didn't release" }] },
      { critic: "Josh", final: -155,
        picks: [{ movie: "Captain America: Brave New World", profit: 4 }, { movie: "How to Train Your Dragon", profit: 87 }, { movie: "Mickey 17", profit: -73 }, { movie: "Frankenstein", profit: -100 }, { movie: "The Running Man", profit: -73 }] },
    ],
  },
  {
    year: 2024,
    label: "Year 2",
    summary: "Sixth men and swap penalties arrive. Josh goes from last place to champion.",
    champion: "Josh",
    teams: [
      { critic: "Josh", final: 364.48,
        picks: [{ movie: "Kingdom of the Planet of the Apes", profit: -11.9 }, { movie: "Garfield", profit: 24.21 }, { movie: "Beetlejuice Beetlejuice", profit: 162.56 }, { movie: "Wicked", profit: 229.34 }, { movie: "The Ministry of Ungentlemanly Warfare", profit: -39.73 }, { movie: "Borderlands (sixth man)", profit: -99.52 }] },
      { critic: "Grant", final: 321.71, extras: "−$20M penalty",
        picks: [{ movie: "Deadpool & Wolverine", profit: 371.89 }, { movie: "Spider-Verse 3", profit: null, note: "didn't release" }, { movie: "Furiosa", profit: -102.35 }, { movie: "Challengers", profit: -8.98 }, { movie: "A Quiet Place: Day One", profit: 66.47 }, { movie: "Civil War (sixth man)", profit: 14.68 }] },
      { critic: "Tyler", final: 219.64,
        picks: [{ movie: "Inside Out 2", profit: 366.2 }, { movie: "Mufasa", profit: 2.02 }, { movie: "Gladiator II", profit: -87.53 }, { movie: "The Fall Guy", profit: -50.9 }, { movie: "IF", profit: -10.15 }, { movie: "Wolfs (sixth man)", profit: -187.86 }] },
      { critic: "Will", final: 121.16, extras: "−$20M penalty",
        picks: [{ movie: "Moana 2", profit: 226.41 }, { movie: "Despicable Me 4", profit: 202.72 }, { movie: "Joker: Folie à Deux", profit: -141.84 }, { movie: "Red One", profit: -158.66 }, { movie: "The Karate Kid", profit: null, note: "didn't release" }, { movie: "Venom: The Last Dance (sixth man)", profit: 12.53 }] },
    ],
  },
  {
    year: 2023,
    label: "Year 1",
    summary: "Five movies each, profit only. Will wins the first title; Josh's summer blockbusters sink him.",
    champion: "Will",
    teams: [
      { critic: "Will", final: 529,
        picks: [{ movie: "Spider-Man: Across the Spider-Verse", profit: 240 }, { movie: "Oppenheimer", profit: 186 }, { movie: "Guardians of the Galaxy Vol. 3", profit: 74 }, { movie: "TMNT: Mutant Mayhem", profit: 29 }, { movie: "John Wick: Chapter 4", profit: 70 }] },
      { critic: "Grant", final: 458,
        picks: [{ movie: "The Super Mario Bros. Movie", profit: 400 }, { movie: "Dune: Part Two", profit: 15, note: "pushed to 2024" }, { movie: "Creed III", profit: 75 }, { movie: "Air", profit: -32 }, { movie: "The Little Mermaid", profit: 15 }] },
      { critic: "Tyler", final: 3,
        picks: [{ movie: "Wonka", profit: 53 }, { movie: "Barbie", profit: 206 }, { movie: "Transformers: Rise of the Beasts", profit: -54 }, { movie: "Beau Is Afraid", profit: -27 }, { movie: "Big George Foreman", profit: -29 }] },
      { critic: "Josh", final: -363,
        picks: [{ movie: "Mission: Impossible – Dead Reckoning", profit: -132 }, { movie: "Indiana Jones and the Dial of Destiny", profit: -130 }, { movie: "The Hunger Games: Songbirds & Snakes", profit: 45 }, { movie: "Fast X", profit: -195 }, { movie: "Evil Dead Rise", profit: 49 }] },
    ],
  },
];

/** 2025's transaction log, straight from the sheet. */
export const OG_MOVES_2025 = [
  { date: "Jan 16", who: "Will", what: "Adds Dog Man", cost: 0 },
  { date: "Aug 18", who: "Tyler", what: "Swaps Michael for Mission: Impossible – The Final Reckoning", cost: 20 },
  { date: "Aug 18", who: "Tyler", what: "Adds The Conjuring: Last Rites, drops Mission: Impossible", cost: 0 },
  { date: "Aug 18", who: "Tyler", what: "Swaps Conjuring for Spider-Man: Beyond the Spider-Verse", cost: 40 },
  { date: "Dec 31", who: "Tyler", what: "Michael and Beyond the Spider-Verse both miss the year", cost: 40 },
  { date: "Dec 31", who: "Will", what: "Moana doesn't release; Dog Man auto-swaps in", cost: 20 },
  { date: "Jan 17", who: "Grant", what: "Swaps 28 Years Later for Five Nights at Freddy's 2", cost: 20 },
];

/** 2025 opening-weekend bets on each critic's first pick ($M). Closest won $50M. */
export const OG_OPENING_BETS_2025 = [
  { critic: "Grant", movie: "Wicked: For Good", guess: 150, actual: 147 },
  { critic: "Josh", movie: "Captain America: Brave New World", guess: 135, actual: 89 },
  { critic: "Will", movie: "Elio", guess: 80, actual: 21 },
  { critic: "Tyler", movie: "Avatar: Fire and Ash", guess: 155, actual: 89 },
];

/** Napkin ideas from the sheet that became the app. */
export const OG_IDEAS = [
  "“Goal: maintain engagement throughout the year.”",
  "Genres as positions: drama at QB, horror at kicker, animated on defense.",
  "Split the year into seasons with a draft each, and head-to-head matchups.",
  "A dashboard with a leaderboard, top pickups and league activity.",
  "A waiver wire you can search by actor and genre.",
  "A hall of fame.",
];
