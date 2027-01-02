"use client";

import { Film, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import type { Movie } from "@/types";

type TalentMovie = { movie_id: string; title: string; release_date: string | null };

interface PickConfirmationDialogProps {
  open: boolean;
  movie: (Movie & { projected?: number; talent?: { movies: TalentMovie[] } }) | null;
  /** Where the pick lands on your team, e.g. "Aug starter", "bench", "actor spot". */
  landing?: string | null;
  /** Starter months you still need, short names. */
  openMonths?: string[];
  onConfirm: () => void;
  onCancel: () => void;
  isSubmitting: boolean;
  error?: string | null;
}

const fmtDate = (d: string | null | undefined) =>
  d ? new Date(d + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }) : null;

export function PickConfirmationDialog({
  open,
  movie,
  landing,
  openMonths = [],
  onConfirm,
  onCancel,
  isSubmitting,
  error,
}: PickConfirmationDialogProps) {
  if (!movie) return null;

  const kind = movie.id.startsWith("actor:") ? "actor" : movie.id.startsWith("director:") ? "director" : "movie";
  const isTalent = kind !== "movie";
  const talentMovies = isTalent ? movie.talent?.movies ?? [] : [];
  const toBench = !!landing?.startsWith("backlot");

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !isSubmitting) onCancel(); }}>
      <DialogContent className="max-w-sm border-primary/25 bg-[#0d0b14]/95 backdrop-blur-xl">
        <DialogHeader>
          <p className="eyebrow text-primary">You&apos;re on the clock</p>
          <DialogTitle className="text-lg">Draft this {kind}?</DialogTitle>
          <DialogDescription className="text-sm">Picks are final once you confirm.</DialogDescription>
        </DialogHeader>

        <div className="ticket flex gap-4 rounded-xl border border-primary/25 bg-white/[0.03] p-4">
          {movie.poster_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={movie.poster_url}
              alt={movie.title}
              className={isTalent ? "size-16 shrink-0 rounded-full object-cover" : "h-24 w-16 shrink-0 rounded-lg object-cover"}
            />
          ) : (
            <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded-lg bg-white/6">
              <Film className="size-6 opacity-30" />
            </div>
          )}

          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-base font-bold leading-tight">{movie.title}</p>
            {!isTalent && (
              <p className="text-sm text-muted-foreground">
                {[fmtDate(movie.release_date), movie.studio].filter(Boolean).join(" · ")}
              </p>
            )}
            {typeof movie.projected === "number" && (
              <p className="mt-auto flex items-baseline gap-1.5">
                <span className="num text-2xl text-primary">{movie.projected.toFixed(1)}</span>
                <span className="eyebrow text-muted-foreground">proj. pts</span>
              </p>
            )}
          </div>
        </div>

        {isTalent && talentMovies.length > 0 && (
          <div>
            <p className="eyebrow mb-1.5 text-muted-foreground">Their movies this season</p>
            <ul className="space-y-1 text-sm">
              {talentMovies.slice(0, 4).map((m) => (
                <li key={m.movie_id} className="flex justify-between gap-3">
                  <span className="truncate">{m.title}</span>
                  <span className="shrink-0 text-muted-foreground">{fmtDate(m.release_date)}</span>
                </li>
              ))}
              {talentMovies.length > 4 && (
                <li className="text-xs text-muted-foreground">+{talentMovies.length - 4} more</li>
              )}
            </ul>
          </div>
        )}

        {landing && (
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-sm">
            <span className="text-muted-foreground">Goes to your </span>
            <span className="font-semibold text-primary">{landing}</span>
            {toBench && openMonths.length > 0 && (
              <p className="mt-1 text-xs text-muted-foreground">
                You still need a starter for {openMonths.join(", ")}.
              </p>
            )}
          </div>
        )}

        {error && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>
        )}

        <div className="flex gap-3 pt-1">
          <Button variant="outline" className="flex-1" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button className="flex-1 bg-primary font-bold text-primary-foreground" onClick={onConfirm} disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Drafting…
              </>
            ) : (
              "Confirm pick"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
