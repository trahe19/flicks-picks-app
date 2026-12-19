/** FlicksPicks ratings: 1.0–10.0 in tenths. Pure helpers (client + server). */

export const RATING_MIN = 1;
export const RATING_MAX = 10;

/** Parses user input to a valid score (rounded to one decimal), or null. */
export function parseScore(input: unknown): number | null {
  const n = typeof input === "number" ? input : parseFloat(String(input ?? ""));
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n * 10) / 10;
  return r >= RATING_MIN && r <= RATING_MAX ? r : null;
}

export function formatScore(n: number | null | undefined): string {
  return n == null ? "–" : Number(n).toFixed(1);
}

/** Rating opens on release day. */
export function canRate(releaseDate: string | null, today: string = new Date().toISOString().slice(0, 10)): boolean {
  return !!releaseDate && releaseDate.slice(0, 10) <= today;
}

/** A word for the score, for labels and the Wrapped card. */
export function scoreWord(n: number): string {
  if (n >= 9.5) return "Masterpiece";
  if (n >= 8.5) return "Great";
  if (n >= 7.5) return "Very good";
  if (n >= 6.5) return "Good";
  if (n >= 5.5) return "Fine";
  if (n >= 4) return "Meh";
  return "Rough";
}

/** Tailwind text color for a score. */
export function scoreTone(n: number | null | undefined): string {
  if (n == null) return "text-muted-foreground";
  if (n >= 8) return "text-emerald-400";
  if (n >= 6.5) return "text-cyan-300";
  if (n >= 5) return "text-amber-300";
  return "text-rose-400";
}
