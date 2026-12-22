import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFollowList, getPublicProfile } from "@/services/ratings.service";
import { canSeeRatings } from "@/services/social.service";
import { FollowButton } from "@/components/ratings/FollowButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

/** Followers / Following for a profile, with a Follow button next to each person. */
export async function FollowListPage({ id, which }: { id: string; which: "followers" | "following" }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const profile = await getPublicProfile(id, user?.id ?? null);
  if (!profile) notFound();
  const visible = await canSeeRatings(id, user?.id ?? null);
  const people = visible ? await getFollowList(id, which) : [];
  const { data: mine } = user && people.length
    ? await createAdminClient().from("follows").select("followee_id").eq("follower_id", user.id).in("followee_id", people.map((p) => p.id))
    : { data: [] as Array<{ followee_id: string }> };
  const iFollow = new Set((mine ?? []).map((f) => f.followee_id));

  const tab = (key: "followers" | "following", label: string) => (
    <Link
      href={`/u/${id}/${key}`}
      aria-current={which === key ? "page" : undefined}
      className={cn("-mb-px border-b-2 px-3 py-2 text-sm font-medium", which === key ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
    >
      {label}
    </Link>
  );

  return (
    <main className="mx-auto max-w-2xl space-y-5 px-4 pb-16 pt-8">
      <Link href={`/u/${id}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> {profile.display_name}
      </Link>
      <nav className="flex border-b">
        {tab("followers", `${profile.followers} follower${profile.followers === 1 ? "" : "s"}`)}
        {tab("following", `${profile.following} following`)}
      </nav>
      {!visible ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground"><Lock className="size-4" /> This profile is friends only.</p>
      ) : people.length === 0 ? (
        <p className="text-sm text-muted-foreground">{which === "followers" ? "No followers yet." : "Not following anyone yet."}</p>
      ) : (
        <ul className="divide-y rounded-xl border">
          {people.map((p) => (
            <li key={p.id} className="flex items-center gap-3 p-3">
              <Avatar className="size-10">
                <AvatarImage src={p.avatar_url ?? undefined} className="object-cover" />
                <AvatarFallback className="text-xs">{p.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <Link href={`/u/${p.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{p.display_name}</Link>
              {user && user.id !== p.id && <FollowButton userId={p.id} following={iFollow.has(p.id)} />}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
