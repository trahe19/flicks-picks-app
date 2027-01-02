import { ChevronDown, Lightbulb, Target } from "lucide-react";
import { cn } from "@/lib/utils";

export type ScoringGame = "quiz" | "goat" | "monthly" | "boxoffice" | "oscars";

type Guide = { title: string; rules: Array<{ label: string; detail: string }>; tips: string[] };

const GUIDES: Record<ScoringGame, Guide> = {
  quiz: {
    title: "How the Movie Quiz is scored",
    rules: [
      { label: "1 point per right answer", detail: "10 questions, so the best score is 10/10." },
      { label: "15 seconds a question", detail: "Running out of time counts as wrong. Speed doesn't add points in solo play." },
      { label: "No penalty for guessing", detail: "A wrong answer and a blank are both 0, so always pick something." },
      { label: "Daily vs Practice", detail: "Daily: one try a day, same questions for everyone, keeps your streak. Practice: unlimited, nothing saved." },
      { label: "Live matches (2–8 players)", detail: "100 points per right answer, plus up to 50 more for answering fast. Wrong answers score 0. Highest total wins." },
    ],
    tips: ["Guess before the clock hits 0: a guess can be right, a timeout never is.", "In a live match, a fast right answer beats a slow one by up to 50 points."],
  },
  goat: {
    title: "How GOAT Draft is scored",
    rules: [
      { label: "Your score = your 10 picks added up", detail: "6 genre spots, 2 flex spots, 1 star and 1 director." },
      { label: "A movie's points", detail: "Its US box office in today's dollars, plus critic scores, plus its audience rating, plus bonuses and Oscar wins (Best Picture is worth the most)." },
      { label: "A star's or director's points", detail: "The average of their movies in the game, plus 3 for each extra movie they have (up to +9)." },
      { label: "25 seconds a pick", detail: "If time runs out, a random movie from the spin is picked for you. Each team gets one re-spin." },
      { label: "Live matches (2–4 players)", detail: "Players take turns in seat order, host first, one pick per turn, until every roster is full. Highest total wins." },
      { label: "Accuracy", detail: "Your total compared with the best possible pick from every spin you got. 100% means you never left points on the table." },
    ],
    tips: [
      "Big, beloved hits score the most: huge box office plus great reviews plus major awards.",
      "Use the star and director spots on people with several classics: the extra-movie bonus adds up.",
      "Points stay hidden until you pick, so trust your movie knowledge.",
    ],
  },
  monthly: {
    title: "How the Monthly Challenge is scored",
    rules: [
      { label: "$100,000 to spend", detail: "Pick 3 movies, 2 actors and a director from the month's new releases. Bigger names cost more." },
      { label: "Movies score FlicksPoints", detail: "The same points as your guild: US box office in the first 4 weeks, profit against budget, critic scores, audience rating and bonuses. Bombs and bad reviews can go negative." },
      { label: "Actors and directors", detail: "They earn a share of the points of their movies that month. Directors and leads get the biggest share, co-leads a smaller one." },
      { label: "Your score = all 6 picks added up", detail: "Scores update daily and lock once every movie's 4 weeks are counted." },
      { label: "Lineups lock", detail: "When the month starts. You can change picks until then." },
    ],
    tips: ["Bargains win months: a cheap movie that overperforms (horror especially) is worth more than a pricey letdown.", "Spread your money: one $50,000 blockbuster leaves little for the rest of your lineup."],
  },
  boxoffice: {
    title: "How Box Office Call is scored",
    rules: [
      { label: "Call the US opening weekend", detail: "Friday to Sunday, previews included, in millions of dollars." },
      { label: "Accuracy = how close you were", detail: "The smaller number divided by the bigger one, rounded. Call $40M on a $50M opening: 80%. Call $100M on a $50M opening: 50%. Always between 0% and 100%." },
      { label: "Your rating", detail: "Your average accuracy with five 50% calls mixed in, so a long, steady record beats one lucky guess." },
      { label: "Calls lock", detail: "At midnight Eastern on the movie's US release date. Results come in the Monday after it opens." },
    ],
    tips: ["Make lots of calls: every scored call pulls your rating toward your real average.", "Check similar movies' openings and early tracking before you call."],
  },
  oscars: {
    title: "How the Awards Ballot is scored",
    rules: [
      { label: "Pick a winner in every category", detail: "Points only for picks that win. Wrong picks score 0." },
      { label: "Best Picture: 3 points", detail: "The other major categories, like directing and acting: 2 points. Craft categories: 1 point." },
      { label: "Ballots lock", detail: "Before the ceremony. Scores update as winners are announced." },
    ],
    tips: ["Don't skip the small categories: every 1-pointer counts in a close race.", "Guild and critics' awards earlier in the season are strong hints."],
  },
};

/** A clear "how you score points" card for an Arcade game (open by default, can be folded away). */
export function ScoringGuide({ game, className, open = true }: { game: ScoringGame; className?: string; open?: boolean }) {
  const g = GUIDES[game];
  return (
    <details open={open} className={cn("group rounded-2xl border bg-card/60 p-4 [&_summary::-webkit-details-marker]:hidden", className)}>
      <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold">
        <Target className="size-4 text-primary" /> {g.title}
        <ChevronDown className="ml-auto size-4 text-muted-foreground transition group-open:rotate-180" />
      </summary>
      <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_minmax(0,16rem)]">
        <ul className="space-y-2">
          {g.rules.map((r) => (
            <li key={r.label} className="text-sm">
              <span className="font-semibold">{r.label}.</span> <span className="text-muted-foreground">{r.detail}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1.5 rounded-xl bg-primary/10 p-3">
          <p className="eyebrow flex items-center gap-1.5 text-primary">
            <Lightbulb className="size-3.5" /> How to do well
          </p>
          {g.tips.map((t) => (
            <p key={t} className="text-xs leading-relaxed text-foreground/90">
              {t}
            </p>
          ))}
        </div>
      </div>
    </details>
  );
}
