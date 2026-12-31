import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { DuelRoom } from "@/components/duel/DuelRoom";
import { createClient } from "@/lib/supabase/server";
import { getAllTimePosters } from "@/services/all-time.service";
import { getMatch } from "@/services/duel.service";
import { getGuessList } from "@/services/arcade-pool.service";
import { DUEL_GAME_LABEL, maxPlayers } from "@/utils/duel";

export const metadata: Metadata = { title: "Live match · Arcade" };
export const dynamic = "force-dynamic";

export default async function DuelPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect(`/login?next=/arcade/duel/${id}`);
  const match = await getMatch(id, user.id).catch(() => null);
  if (!match) notFound();
  const [posters, options] = await Promise.all([getAllTimePosters(), match.game === "frames" || match.game === "grid" ? getGuessList() : Promise.resolve([] as Array<[string, string]>)]);
  return (
    <main className="mx-auto max-w-5xl space-y-8 px-4 py-10">
      <ArcadeTabs active={match.game} />
      <header className="text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-primary">{match.players.length + match.invited.length > 2 ? `Live · up to ${maxPlayers(match.game)} players` : "Live match"}</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">{DUEL_GAME_LABEL[match.game]}</h1>
      </header>
      <DuelRoom initial={match} meId={user.id} posters={posters} options={options} />
    </main>
  );
}
