import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Film, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "You're invited · FlicksPicks" };

type Props = { searchParams: Promise<{ code?: string }> };

/** Public details for an invite (guild name, who runs it, how many have joined). */
async function invitePreview(code: string) {
  const admin = createAdminClient();
  const { data: g } = await admin
    .from("guilds")
    .select("id, name, season_year, is_simulation, owner_id")
    .eq("invite_code", code)
    .eq("is_active", true)
    .maybeSingle();
  if (!g) return null;
  const [{ data: owner }, { count }] = await Promise.all([
    admin.from("profiles").select("display_name").eq("id", g.owner_id).maybeSingle(),
    admin.from("guild_critics").select("critic_id", { count: "exact", head: true }).eq("guild_id", g.id),
  ]);
  return { name: g.name, season: g.season_year, practice: !!g.is_simulation, owner: owner?.display_name?.split(" ")[0] ?? null, members: count ?? 1 };
}

/** Where invite links land: signed in → join right away; signed out → see the invite, then sign up. */
export default async function JoinInvitePage({ searchParams }: Props) {
  const { code: raw } = await searchParams;
  const code = raw?.trim().toUpperCase();
  if (!code) redirect("/");
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(`/guilds/join?code=${encodeURIComponent(code)}`);

  const p = await invitePreview(code);
  const next = `/login?next=${encodeURIComponent(`/guilds/join?code=${code}`)}`;
  return (
    <div className="space-y-5 rounded-2xl border bg-card p-8 text-center shadow-sm">
      <div className="flex items-center justify-center gap-2 text-muted-foreground">
        <Film className="size-4" />
        <span className="text-xs font-semibold uppercase tracking-widest">FlicksPicks</span>
      </div>
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/15 text-primary">
        <Trophy className="size-6" />
      </div>
      <div className="space-y-2">
        <h1 className="text-lg font-semibold">
          {p ? `${p.owner ? `${p.owner} invited you to` : "You're invited to"} ${p.name}` : "That invite code didn't match a guild"}
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {!p
            ? "Double-check the code with whoever sent it. You can still sign up and look around."
            : p.practice
              ? `A practice guild replaying the ${p.season} movie season. Draft together, then fast-forward month by month and see how your picks would have scored.`
              : `FlicksPicks is fantasy football for movies: draft this year's releases, set a lineup every month, and win matchups on box office, reviews and buzz. ${p.members} ${p.members === 1 ? "critic has" : "critics have"} joined so far. Free to play.`}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Button asChild>
          <Link href={next}>{p ? "Sign up free and join" : "Sign up free"}</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href={next}>I already have an account</Link>
        </Button>
      </div>
    </div>
  );
}
