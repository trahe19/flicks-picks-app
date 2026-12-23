import Link from "next/link";
import { Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getRecommendations } from "@/services/recommend.service";
import { ForYouList } from "./ForYouList";

/** "For you" row on the Movies page: picks from your ratings, Top Four and favorite genres. */
export async function ForYou() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { picks, rated } = await getRecommendations(user.id, 12).catch(() => ({ picks: [], rated: 0 }));

  if (!picks.length) {
    return (
      <section className="flex items-center gap-4 rounded-2xl border border-dashed p-5">
        <Sparkles className="size-7 shrink-0 text-primary" />
        <div className="text-sm">
          <p className="font-semibold">Picks for you show up here</p>
          <p className="text-muted-foreground">
            {rated ? "Rate a few more movies you loved (7 or higher) and we'll find more like them." : "Rate a few movies you love and we'll recommend more like them."}{" "}
            <Link href="/movies" className="font-medium text-primary hover:underline">Find movies to rate</Link>
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="flex items-center gap-2 text-xl font-bold">
          <Sparkles className="size-5 text-primary" /> For you
        </h2>
        <p className="text-xs text-muted-foreground">Seen one? Tap Seen it and it moves to your watched list</p>
      </div>
      <ForYouList picks={picks} />
    </section>
  );
}
