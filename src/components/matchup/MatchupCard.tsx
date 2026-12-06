import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MatchupWithScores } from "@/types";
import { MONTH_NAMES } from "@/utils/season";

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
      <Avatar className="size-10">
        <AvatarImage src={critic.avatar_url ?? undefined} />
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <span className="text-sm font-medium text-center line-clamp-1">{critic.display_name}</span>
      <span className={cn("text-xl font-bold tabular-nums", isWinner ? "text-primary" : "text-foreground")}>
        {score ? score.total_score.toFixed(1) : "—"}
      </span>
      {score && (
        <div className="text-xs text-muted-foreground space-y-0.5 text-center">
          <p>BO: {score.box_office_score.toFixed(1)}</p>
          <p>Awards: {score.awards_score.toFixed(1)}</p>
          <p>Ratings: {score.ratings_score.toFixed(1)}</p>
        </div>
      )}
    </div>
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
