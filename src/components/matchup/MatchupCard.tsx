import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MatchupWithScores, MovieScoreBreakdown } from "@/types";
import { MONTH_NAMES } from "@/utils/season";
import { ProfileLink } from "@/components/profile/ProfileLink";

interface MatchupCardProps {
  matchup: MatchupWithScores;
  className?: string;
}

function CriticSide({
  critic,
  score,
  isWinner,
}: {
  critic: MatchupWithScores["critic_a"];
  score: MatchupWithScores["score_a"];
  isWinner: boolean;
}) {
  const initials = critic.display_name.split(" ").map((n) => n[0]).join("").slice(0, 2).toUpperCase();

  return (
    <div className={cn("flex flex-col items-center gap-2 p-4 flex-1 rounded-lg", isWinner && "bg-primary/10")}>
      {isWinner && <Trophy className="size-4 text-primary mb-1" />}
      <ProfileLink id={critic.id} className="flex flex-col items-center gap-2 text-center">
      <Avatar className="size-10">
        <AvatarImage src={critic.avatar_url ?? undefined} />
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <span className="text-center">
        <span className="block text-sm font-medium line-clamp-1">{critic.team_name?.trim() || critic.display_name}</span>
        {critic.team_name?.trim() && <span className="block text-[11px] text-muted-foreground line-clamp-1">{critic.display_name}</span>}
      </span>
      </ProfileLink>
      <span className={cn("text-xl font-bold tabular-nums", isWinner ? "text-primary" : "text-foreground")}>
        {score ? Number(score.total_score).toFixed(1) : "—"}
      </span>
      {score && (
        <div className="w-full space-y-2">
          {/* Category split only once something has scored (all zeros before release is just noise). */}
          {Number(score.total_score) !== 0 && (
            <div className="flex justify-center gap-3 text-[11px] text-muted-foreground">
              <span title="Box office">BO {Number(score.box_office_score).toFixed(1)}</span>
              <span title="Reviews">Reviews {Number(score.ratings_score).toFixed(1)}</span>
              <span title="Bonuses">Bonus {Number(score.awards_score).toFixed(1)}</span>
            </div>
          )}
          <TopMovies breakdown={score.breakdown} />
        </div>
      )}
    </div>
  );
}

function TopMovies({ breakdown }: { breakdown: unknown }) {
  const rows = (Array.isArray(breakdown) ? (breakdown as MovieScoreBreakdown[]) : [])
    .slice(0, 5);
  if (rows.length === 0) {
    return <p className="text-center text-[11px] text-muted-foreground">No starters this month</p>;
  }
  return (
    <ul className="space-y-0.5 text-[11px]">
      {rows.map((b) => (
        <li key={b.movie_id} className="flex justify-between gap-2">
          <span className="min-w-0 truncate text-muted-foreground">
            {b.title}
            {b.bonuses?.length ? <span className="text-primary"> · {b.bonuses.join(", ")}</span> : null}
            {b.box_office_missing ? (
              <span className="opacity-70"> · box office not reported yet</span>
            ) : b.profit_pending && b.total_points !== 0 ? (
              <span className="opacity-70"> · profit pending</span>
            ) : null}
          </span>
          <span className="tabular-nums">{b.total_points.toFixed(1)}</span>
        </li>
      ))}
    </ul>
  );
}

export function MatchupCard({ matchup, className }: MatchupCardProps) {
  const monthLabel = MONTH_NAMES[matchup.month - 1];
  const aWins = matchup.winner_id === matchup.critic_a_id;
  const bWins = matchup.winner_id === matchup.critic_b_id;
  const isPending = !matchup.is_final;
  const isTie = matchup.is_final && matchup.winner_id === null && !matchup.is_bye;

  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="px-4 py-2 border-b flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">{monthLabel}</span>
        <Badge variant={isPending ? "secondary" : "gold"}>
          {matchup.is_bye ? "Bye" : isPending ? "Live" : isTie ? "Final · Tie" : "Final"}
        </Badge>
      </div>
      <CardContent className="p-0">
        <div className="flex items-stretch gap-1 p-2">
          <CriticSide critic={matchup.critic_a} score={matchup.score_a} isWinner={aWins} />
          {matchup.is_bye ? (
            <div className="flex flex-1 items-center justify-center p-4 text-center text-sm text-muted-foreground">
              Sits out this month — no win or loss
            </div>
          ) : (
            <>
              <div className="flex items-center justify-center text-muted-foreground font-bold text-sm px-2">
                VS
              </div>
              <CriticSide critic={matchup.critic_b} score={matchup.score_b} isWinner={bWins} />
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
