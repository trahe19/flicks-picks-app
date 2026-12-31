/**
 * Playoff format and awards scoring (pure, shared by the playoff service and tests).
 *
 *  • 8+ critics: top 4. #1 and #2 get byes; #3 v #4 in the Globes round; Awards Night is a
 *    three-way final (#1, #2, Globes winner).
 *  • 3–7 critics: top 3. #1 gets a bye; #2 v #3 in the Globes round; winner v #1 on Awards Night.
 *  • 2 critics: straight to Awards Night.
 *  • The Razzie (commissioner switch): the bottom two play a consolation final on Awards Night;
 *    the loser takes home the Razzie.
 *
 * Point values live here only (they are not shown on the site).
 */

export type AwardShow = "globes" | "oscars";
export type AwardTier = "major" | "craft" | "picture";
export type PlayoffRound = "semifinal" | "final" | "razzie";

export const AWARD_POINTS: Record<AwardShow, Record<AwardTier, { nom: number; win: number }>> = {
  globes: { major: { nom: 1, win: 3 }, craft: { nom: 0.5, win: 1.5 }, picture: { nom: 2, win: 6 } },
  oscars: { major: { nom: 2, win: 6 }, craft: { nom: 1, win: 3 }, picture: { nom: 4, win: 15 } },
};

/** Share of a person award (acting, directing) that goes to whoever owns the movie. */
export const PERSON_AWARD_MOVIE_SHARE = 0.5;

/** Points one award result is worth in a round (null = doesn't count in that round). */
export function awardValue(show: AwardShow, tier: AwardTier, won: boolean, round: PlayoffRound): number {
  const p = AWARD_POINTS[show][tier];
  if (round === "semifinal") {
    // Globes round: Globe nominations and wins, plus Oscar nominations.
    if (show === "globes") return won ? p.win : p.nom;
    return p.nom;
  }
  // Awards Night (final and Razzie): Oscar nominations and wins.
  if (show !== "oscars") return 0;
  return won ? p.win : p.nom;
}

export interface Seat {
  seed: number;
}

export interface BracketPlan {
  playoffTeams: number;
  /** Globes-round matchup seeds, if any. */
  semifinal: [number, number] | null;
  /** Awards Night seeds known up front (byes); the Globes winner fills the open seat. */
  finalSeeds: number[];
  finalSize: 2 | 3;
  /** Razzie seeds (bottom two), or null. */
  razzie: [number, number] | null;
}

export function bracketPlan(critics: number, razzieEnabled: boolean): BracketPlan | null {
  if (critics < 2) return null;
  let plan: BracketPlan;
  if (critics >= 8) plan = { playoffTeams: 4, semifinal: [3, 4], finalSeeds: [1, 2], finalSize: 3, razzie: null };
  else if (critics >= 3) plan = { playoffTeams: 3, semifinal: [2, 3], finalSeeds: [1], finalSize: 2, razzie: null };
  else plan = { playoffTeams: 2, semifinal: null, finalSeeds: [1, 2], finalSize: 2, razzie: null };
  if (razzieEnabled && critics - plan.playoffTeams >= 2) plan.razzie = [critics - 1, critics];
  return plan;
}

export function playoffFormat(critics: number): string {
  if (critics >= 8) return "Top 4. #1 and #2 get byes, #3 v #4 in the Globes round, then a three-way Awards Night final";
  if (critics >= 3) return "Top 3. #1 gets a bye, #2 v #3 in the Globes round, winner v #1 on Awards Night";
  return "The top 2 meet on Awards Night";
}

/** Highest score wins; ties go to the higher seed (lower number). */
export function pickWinner(sides: Array<{ id: string; seed: number; score: number }>): string {
  return [...sides].sort((a, b) => b.score - a.score || a.seed - b.seed)[0].id;
}

/** Lowest score loses (the Razzie); ties go against the lower seed (higher number). */
export function pickLoser(sides: Array<{ id: string; seed: number; score: number }>): string {
  return [...sides].sort((a, b) => a.score - b.score || b.seed - a.seed)[0].id;
}

export interface AwardCategory {
  show: AwardShow;
  name: string;
  tier: AwardTier;
  /** Goes to a person (acting, directing) rather than the movie. */
  person: boolean;
}

const cat = (show: AwardShow, tier: AwardTier, person: boolean, names: string[]): AwardCategory[] => names.map((name) => ({ show, name, tier, person }));

/** Every category counts, in tiers. Admins pick from these when entering nominations. */
export const AWARD_CATEGORIES: AwardCategory[] = [
  ...cat("oscars", "picture", false, ["Best Picture"]),
  ...cat("oscars", "major", true, ["Director", "Actor", "Actress", "Supporting Actor", "Supporting Actress"]),
  ...cat("oscars", "major", false, ["Original Screenplay", "Adapted Screenplay", "Animated Feature"]),
  ...cat("oscars", "craft", false, [
    "Cinematography", "Film Editing", "Production Design", "Costume Design", "Makeup and Hairstyling",
    "Original Score", "Original Song", "Sound", "Visual Effects", "Casting",
  ]),
  ...cat("globes", "picture", false, ["Best Picture, Drama", "Best Picture, Musical or Comedy"]),
  ...cat("globes", "major", true, [
    "Director", "Actor, Drama", "Actress, Drama", "Actor, Musical or Comedy", "Actress, Musical or Comedy",
    "Supporting Actor", "Supporting Actress",
  ]),
  ...cat("globes", "major", false, ["Screenplay", "Animated Picture"]),
  ...cat("globes", "craft", false, ["Original Score", "Original Song", "Cinematic and Box Office Achievement"]),
];

export function findCategory(show: string, name: string): AwardCategory | undefined {
  return AWARD_CATEGORIES.find((c) => c.show === show && c.name === name);
}
