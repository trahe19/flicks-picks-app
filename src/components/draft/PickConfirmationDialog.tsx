"use client";

import { Film, Loader2, Clapperboard } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { genreColor } from "@/utils/draft-format.utils";
import type { Movie } from "@/types";

interface PickConfirmationDialogProps {
  open: boolean;
  movie: Movie | null;
  onConfirm: () => void;
  onCancel: () => void;
  isSubmitting: boolean;
  error?: string | null;
}

export function PickConfirmationDialog({
  open,
  movie,
  onConfirm,
  onCancel,
  isSubmitting,
  error,
}: PickConfirmationDialogProps) {
  if (!movie) return null;

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v && !isSubmitting) onCancel(); }}>
      <DialogContent
        className="max-w-sm"
        style={{ background: "oklch(0.14 0.02 252 / 95%)", backdropFilter: "blur(24px)" }}
      >
        <DialogHeader>
          <div className="flex items-center gap-2 mb-1">
            <Clapperboard className="size-4" style={{ color: "var(--neon-cyan)" }} />
            <DialogTitle className="text-base">
              Draft this {movie.id.startsWith("actor:") ? "actor" : movie.id.startsWith("director:") ? "director" : "movie"}?
            </DialogTitle>
          </div>
          <DialogDescription className="text-sm">
            This pick is permanent. Make sure you want to lock this in.
          </DialogDescription>
        </DialogHeader>

        {/* Movie card */}
        <div
          className="flex gap-4 rounded-xl p-4 border"
          style={{
            background: "oklch(0.16 0.015 252 / 70%)",
            borderColor: "oklch(0.82 0.14 78 / 25%)",
            boxShadow: "0 0 24px oklch(0.82 0.14 78 / 12%)",
          }}
        >
          {/* Poster */}
          {movie.poster_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={movie.poster_url}
              alt={movie.title}
              className="w-16 h-24 object-cover rounded-lg shrink-0"
            />
          ) : (
            <div className="w-16 h-24 rounded-lg bg-white/6 flex items-center justify-center shrink-0">
              <Film className="size-6 opacity-30" />
            </div>
          )}

          {/* Info */}
          <div className="flex flex-col gap-1.5 min-w-0">
            <p className="text-base font-bold leading-tight" style={{ color: "var(--neon-cyan)" }}>
              {movie.title}
            </p>
            {movie.release_year && (
              <p className="text-sm text-muted-foreground">{movie.release_year}</p>
            )}
            <div className="flex flex-wrap gap-1 mt-0.5">
              {movie.genres?.slice(0, 2).map((g) => (
                <span
                  key={g}
                  className={cn("text-[10px] px-2 py-0.5 rounded-full border", genreColor(g))}
                >
                  {g}
                </span>
              ))}
            </div>
            {movie.runtime_minutes && (
              <p className="text-xs text-muted-foreground mt-auto">
                {movie.runtime_minutes} min
              </p>
            )}
          </div>
        </div>

        {/* Error */}
        {error && (
          <p className="text-sm text-destructive bg-destructive/10 rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        {/* Actions */}
        <div className="flex gap-3 pt-1">
          <Button
            variant="outline"
            className="flex-1"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            className="flex-1 cinematic-glow font-bold"
            onClick={onConfirm}
            disabled={isSubmitting}
            style={{
              background: "linear-gradient(135deg, var(--neon-blue), var(--neon-cyan))",
              color: "oklch(0.06 0 0)",
            }}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="size-4 mr-2 animate-spin" />
                Drafting…
              </>
            ) : (
              "Confirm Pick"
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
