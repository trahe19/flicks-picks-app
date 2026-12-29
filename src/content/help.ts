/**
 * Short answers for search + the Help widget. Keep each answer to 1–3 sentences
 * and link to the page that explains it fully. Source of truth for rules is
 * /how-to-play — update both when rules change.
 */
export interface HelpArticle {
  id: string;
  question: string;
  answer: string;
  href: string;
  /** Extra words people might type (synonyms, slang). */
  keywords: string[];
}

export const HELP_ARTICLES: HelpArticle[] = [
  {
    id: "what-is",
    question: "What is FlicksPicks?",
    answer: "A fantasy movie league. You and your friends draft upcoming releases, start them in the month they come out, and score points on box office, profit, critics and audience scores.",
    href: "/how-to-play",
    keywords: ["start", "new", "basics", "how", "play", "explain", "begin", "rules"],
  },
  {
    id: "guild",
    question: "What's a guild and how do I join one?",
    answer: "A guild is your private league. Create one and share its invite code, or enter a friend's code on your Fantasy page. You can be in up to 2 guilds.",
    href: "/guilds/join",
    keywords: ["league", "join", "invite", "code", "create", "friends", "group"],
  },
  {
    id: "draft",
    question: "How does the draft work?",
    answer: "The guild owner runs a live snake draft. You draft one movie for each month left in the season plus 3 bench spots. If your clock runs out, you get your top queued movie, or the most anticipated one left.",
    href: "/how-to-play",
    keywords: ["draft", "snake", "pick", "clock", "queue", "auto", "timer", "order"],
  },
  {
    id: "lineup",
    question: "How do lineups and starters work?",
    answer: "A movie plays in the month it releases. Up to 3 of your movies from that month start and score; the rest sit on your bench. Set starters before a movie hits theaters, or we start your most anticipated ones for you.",
    href: "/how-to-play",
    keywords: ["lineup", "start", "starter", "bench", "month", "sit", "set", "roster"],
  },
  {
    id: "scoring",
    question: "How are points scored?",
    answer: "Starters score on their first 4 weeks in US theaters: box office, profit against their budget, critic reviews, audience ratings, and bonuses for standout runs. Big hits score big; bombs can go negative.",
    href: "/how-to-play",
    keywords: ["points", "score", "scoring", "box office", "gross", "money", "profit", "budget", "critics", "rotten", "metacritic", "imdb", "audience"],
  },
  {
    id: "negative",
    question: "Can a movie score negative points?",
    answer: "Yes. A big-budget bomb that earns back less than its budget loses profit points, and bad reviews subtract critic and audience points. A cheap breakout can beat a superhero movie.",
    href: "/how-to-play",
    keywords: ["negative", "minus", "bomb", "flop", "lose"],
  },
  {
    id: "talent",
    question: "How do actors and directors score?",
    answer: "You draft a few actors and directors and start them each month. They earn a share of their movie's points: leads and directors the most, co-leads a smaller share. Supporting roles don't score.",
    href: "/how-to-play",
    keywords: ["actor", "actress", "director", "talent", "cast", "star", "people"],
  },
  {
    id: "matchups",
    question: "How do matchups work?",
    answer: "Every month, April–December, you face one guild-mate head to head. Higher score wins. Best records after December make the playoffs.",
    href: "/how-to-play",
    keywords: ["matchup", "versus", "vs", "opponent", "win", "week", "head to head", "standings", "record"],
  },
  {
    id: "vault",
    question: "What is the Vault?",
    answer: "The Vault is free agency: every movie nobody owns that hasn't opened yet. You get $100 Vault Bucks a season to bid blind. Bids settle every Wednesday and you only pay if you win.",
    href: "/how-to-play",
    keywords: ["vault", "free agent", "waiver", "bid", "bucks", "pickup", "add", "drop"],
  },
  {
    id: "playoffs",
    question: "How do playoffs work?",
    answer: "The best records play for the Flicks Cup: top 4 in guilds of 8+ (#1 and #2 get byes, then a three-way Oscar Night final), top 3 in smaller guilds (#1 gets a bye). The Golden Globes round counts Globe nominations and wins plus Oscar nominations; Oscar Night counts Oscar nominations and wins. The bottom two play for the Razzie.",
    href: "/how-to-play",
    keywords: ["playoff", "oscar", "globe", "award", "final", "semifinal", "champion", "best picture"],
  },
  {
    id: "delays",
    question: "What if a movie gets delayed?",
    answer: "Release dates move, like injuries in any fantasy league. The movie plays in its new release month. If it leaves the season, it scores nothing, so keep an eye on the news.",
    href: "/news",
    keywords: ["delay", "delayed", "moved", "postponed", "date", "release", "streaming"],
  },
  {
    id: "practice",
    question: "Can I practice before a real season?",
    answer: "Yes. A simulation replays a past season against bots with real movies and box office, and you can skip ahead a week or a month at a time.",
    href: "/how-to-play",
    keywords: ["practice", "sim", "simulate", "simulation", "test", "bots", "try", "demo"],
  },
  {
    id: "ratings",
    question: "How do ratings work?",
    answer: "Rate any movie, actor or director from 1.0 to 10.0. The FlicksPicks score is everyone's average. Ratings don't affect fantasy points.",
    href: "/top",
    keywords: ["rate", "rating", "review", "score", "flickspicks score", "top rated", "stars"],
  },
  {
    id: "season",
    question: "When does the season run?",
    answer: "Movies released in US theaters April through December count, with playoffs during awards season.",
    href: "/how-to-play",
    keywords: ["season", "when", "calendar", "april", "december", "year", "dates"],
  },
  {
    id: "trade",
    question: "How do I trade?",
    answer: "Open All Teams in your guild and tap Trade on a team. Movies, actors, directors and Vault Bucks can all be traded, and the other player has to accept.",
    href: "/how-to-play",
    keywords: ["trade", "trades", "trading", "swap", "exchange", "offer", "deal"],
  },
  {
    id: "start-league",
    question: "How do I start a league and invite friends?",
    answer: "Tap Start a league, pick your settings, then share the invite link or code. Friends join with it, and you schedule the draft once everyone's in. You can be in up to 2 guilds.",
    href: "/guilds/new",
    keywords: ["start", "create", "new league", "make", "invite", "friends", "link", "code", "commissioner", "host", "limit"],
  },
  {
    id: "roster-limits",
    question: "How many movies, actors and directors can I draft?",
    answer: "Each league sets its own roster: a number of movies plus a few actor and director slots. Once your movie spots are full, the draft room asks you to pick an actor or director instead.",
    href: "/how-to-play",
    keywords: ["roster", "limit", "spots", "full", "how many", "slots", "picks", "rounds", "actors", "directors"],
  },
  {
    id: "box-office-missing",
    question: "Why does my movie say box office not reported?",
    answer: "Some movies take a while to get US box office numbers. Until they do, the movie keeps its review points but can't score below 0, and box office points arrive once the number is reported.",
    href: "/how-to-play",
    keywords: ["box office", "not reported", "missing", "zero", "0", "wrong score", "pending", "profit pending"],
  },
  {
    id: "notifications",
    question: "How do I turn notifications on or off?",
    answer: "Open Settings from your avatar menu. You can turn phone notifications on and pick which kinds you get, like friends' posts, the daily quiz and league updates.",
    href: "/profile",
    keywords: ["notifications", "notify", "push", "alerts", "phone", "turn off", "mute", "emails"],
  },
  {
    id: "lobby-studio",
    question: "What are the Lobby and Studio?",
    answer: "The Lobby is the feed of posts, edits and ratings from people you follow. Studio is where you make short movie edits to post there.",
    href: "/lobby",
    keywords: ["lobby", "feed", "studio", "edit", "edits", "post", "posts", "video", "clips"],
  },
  {
    id: "arcade",
    question: "What's in the Arcade?",
    answer: "Quick movie games you can play any time, like the daily quiz, GOAT Draft and the Monthly Challenge. They're separate from your league and don't affect your fantasy score.",
    href: "/arcade",
    keywords: ["arcade", "games", "quiz", "goat", "challenge", "monthly challenge", "daily"],
  },
  {
    id: "contact",
    question: "How do I report a bug or contact the team?",
    answer: "Just type it here and tap Send to the team. Add your email if you want a reply. We read every message.",
    href: "/about",
    keywords: ["bug", "report", "contact", "support", "email", "team", "broken", "feedback", "problem"],
  },
];
/** Questions shown as one-tap chips in the Help widget. */
export const SUGGESTED_HELP_IDS = ["what-is", "scoring", "lineup", "vault", "practice"];
