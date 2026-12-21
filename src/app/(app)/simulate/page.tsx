import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/PageHeader";
import { SimulationForm } from "@/components/admin/SimulationForm";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isPremium } from "@/services/premium.service";
import { simSeasons, SIM_OLDEST_SEASON } from "@/utils/premium";

export const metadata: Metadata = { title: "Season simulator" };
export const maxDuration = 300;

export default async function UserSimulatePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  const premium = await isPremium(user.id);
  const now = new Date();
  const { data: mine } = await createAdminClient()
    .from("guilds")
    .select("id, name, sim_date")
    .eq("is_simulation", true)
    .eq("owner_id", user.id)
    .order("created_at", { ascending: false });
  return (
    <div className="max-w-3xl space-y-6">
      <PageHeader
        title="Season simulator"
        description="Replay a real season as a practice league against bots: draft, set lineups, bid, trade, then move the calendar and watch it score with the real box office. Practice leagues don't count toward your league limit."
      />
      <div className="rounded-xl border p-4">
        <SimulationForm
          seasons={simSeasons(premium, now)}
          thisYear={now.getUTCFullYear()}
          thisMonth={now.getUTCMonth() + 1}
          lockedNote={premium ? undefined : `Seasons back to ${SIM_OLDEST_SEASON} come with Premium.`}
        />
      </div>
      {!premium && (
        <p className="text-sm text-muted-foreground">
          Want older seasons?{" "}
          <Link href="/premium" className="text-primary hover:underline">
            See Premium
          </Link>
          .
        </p>
      )}
      {!!mine?.length && (
        <section className="space-y-2">
          <h2 className="font-semibold">Your practice leagues</h2>
          <ul className="divide-y rounded-xl border text-sm">
            {mine.map((s) => (
              <li key={s.id} className="flex items-center justify-between p-3">
                <Link href={`/guilds/${s.id}`} className="font-medium hover:text-primary">
                  {s.name}
                </Link>
                <span className="text-xs text-muted-foreground">at {s.sim_date?.slice(0, 10) ?? "—"}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
