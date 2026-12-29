"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Film, Shuffle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createDraftSchema, type CreateDraftFormValues } from "@/lib/schemas/guild.schema";
import { createDraftAction } from "@/app/(app)/guilds/[guildId]/actions";
import { rosterSizeFor, DEFAULT_BENCH_SIZE } from "@/utils/lineup";
import { defaultDraftTime } from "@/components/draft/dateInput";

interface CreateDraftDialogProps {
  guildId: string;
  seasonYear: number;
  benchSize?: number;
  talentPicks?: number;
  /** The guild's date (a practice guild has its own calendar). */
  today?: string;
}

export function CreateDraftDialog({ guildId, seasonYear, benchSize = DEFAULT_BENCH_SIZE, talentPicks = 0, today }: CreateDraftDialogProps) {
  const rounds = rosterSizeFor(seasonYear, today ? new Date(today) : new Date(), benchSize);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const { register, handleSubmit, control, formState: { errors, isSubmitting } } =
    useForm<CreateDraftFormValues>({
      resolver: zodResolver(createDraftSchema),
      defaultValues: {
        scheduled_at: defaultDraftTime(),
        time_per_pick_seconds: 90,
        randomize_order: true,
      },
    });

  async function onSubmit(values: CreateDraftFormValues) {
    setServerError(null);
    // The input is in the owner's local time; store it as an absolute moment.
    const result = await createDraftAction(guildId, { ...values, scheduled_at: new Date(values.scheduled_at).toISOString() });
    if (result.error) {
      setServerError(result.error);
      return;
    }
    setOpen(false);
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Film className="size-4 mr-1.5" />
          Schedule Draft
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Schedule your draft</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 pt-2">
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <p className="font-medium">{rounds + talentPicks} rounds</p>
            <p className="text-xs text-muted-foreground mt-0.5">
              {rounds} movies (one per month left plus {benchSize} bench){talentPicks > 0 ? ` and ${talentPicks} actors/directors` : ""}. Draft any mix of months you like.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="draft-when">Draft date &amp; time</Label>
            <Input id="draft-when" type="datetime-local" {...register("scheduled_at")} />
            {errors.scheduled_at && <p className="text-xs text-destructive">{errors.scheduled_at.message}</p>}
            <p className="text-xs text-muted-foreground">In your time zone. Everyone sees it in theirs, and the draft starts automatically.</p>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="draft-timer">Seconds / Pick</Label>
              <Input
                id="draft-timer"
                type="number"
                min={30}
                max={300}
                {...register("time_per_pick_seconds", { valueAsNumber: true })}
              />
              {errors.time_per_pick_seconds && (
                <p className="text-xs text-destructive">{errors.time_per_pick_seconds.message}</p>
              )}
            </div>
          </div>

          <Controller
            name="randomize_order"
            control={control}
            render={({ field }) => (
              <button
                type="button"
                onClick={() => field.onChange(!field.value)}
                className={`flex items-center gap-3 w-full rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                  field.value
                    ? "border-[var(--neon-cyan)] bg-[var(--neon-cyan)]/8 text-[var(--neon-cyan)]"
                    : "border-border text-muted-foreground hover:border-border/80"
                }`}
              >
                <Shuffle className="size-4 shrink-0" />
                <span className="flex-1 text-left">Randomize draft order</span>
                <span className="text-xs opacity-60">
                  {field.value ? "On" : "Off"}
                </span>
              </button>
            )}
          />

          <p className="text-xs text-muted-foreground">
            Draft order follows current guild member list. You can start the draft from the guild page when ready.
          </p>

          {serverError && (
            <p className="text-xs text-destructive">{serverError}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Scheduling…" : "Schedule Draft"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
