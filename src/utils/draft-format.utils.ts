import type { DraftFormat, DraftStatus } from "@/types/draft";

export function formatDraftStatus(status: DraftStatus): string {
  switch (status) {
    case "active":    return "Live";
    case "completed": return "Complete";
    case "pending":   return "Pending";
    case "cancelled": return "Cancelled";
    default:          return status;
  }
}

export function formatDraftFormat(format: DraftFormat): string {
  switch (format) {
    case "snake":   return "Snake";
    case "linear":  return "Linear";
    case "auction": return "Auction";
    case "custom":  return "Custom";
    default:        return format;
  }
}

export function formatPickLabel(round: number, pickInRound: number): string {
  return `R${round}.${pickInRound}`;
}

export function formatOverallPick(pickIndex: number): string {
  return `Pick ${pickIndex + 1}`;
}

export function getStatusVariant(
  status: DraftStatus
): "default" | "secondary" | "gold" | "destructive" | "outline" {
  switch (status) {
    case "active":    return "gold";
    case "completed": return "secondary";
    case "pending":   return "outline";
    case "cancelled": return "destructive";
    default:          return "secondary";
  }
}

/** Genre → colour token for genre chips. Falls back to a neutral style. */
export function genreColor(genre: string): string {
  const map: Record<string, string> = {
    "Action":              "bg-orange-500/15 text-orange-400 border-orange-500/25",
    "Adventure":           "bg-amber-500/15 text-amber-400 border-amber-500/25",
    "Animation":           "bg-purple-500/15 text-purple-400 border-purple-500/25",
    "Comedy":              "bg-yellow-500/15 text-yellow-400 border-yellow-500/25",
    "Drama":               "bg-blue-500/15 text-blue-400 border-blue-500/25",
    "Fantasy":             "bg-violet-500/15 text-violet-400 border-violet-500/25",
    "Horror":              "bg-red-500/15 text-red-400 border-red-500/25",
    "Mystery":             "bg-teal-500/15 text-teal-400 border-teal-500/25",
    "Romance":             "bg-pink-500/15 text-pink-400 border-pink-500/25",
    "Science Fiction":     "bg-cyan-500/15 text-cyan-400 border-cyan-500/25",
    "Thriller":            "bg-rose-500/15 text-rose-400 border-rose-500/25",
    "Spy Thriller":        "bg-rose-500/15 text-rose-400 border-rose-500/25",
    "Psychological Thriller": "bg-rose-500/15 text-rose-400 border-rose-500/25",
    "Western":             "bg-orange-500/15 text-orange-400 border-orange-500/25",
    "History":             "bg-stone-500/15 text-stone-400 border-stone-500/25",
    "Period Drama":        "bg-stone-500/15 text-stone-400 border-stone-500/25",
    "Sport":               "bg-green-500/15 text-green-400 border-green-500/25",
    "Music":               "bg-indigo-500/15 text-indigo-400 border-indigo-500/25",
  };
  return map[genre] ?? "bg-white/8 text-muted-foreground border-white/10";
}
