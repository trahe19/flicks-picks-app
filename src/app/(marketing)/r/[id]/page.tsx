import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPost, getArcadePost } from "@/services/lobby.service";
import { getComments } from "@/services/social.service";
import { PostCard } from "@/components/lobby/PostCard";
import { ArcadeCard } from "@/components/lobby/ArcadeCard";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const id = (await params).id;
  const post = await getPost(id, null);
  if (post) return { title: `${post.user.name} on ${post.movie.title}` };
  const a = await getArcadePost(id, null);
  return { title: a ? `${a.user.name}: ${a.headline}` : "Post" };
}

/** One rating post with its comments open (where notifications land). */
export default async function PostPage({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  // A post is either a rating or a Lobby post: look both up (and its comments) at once.
  const [post, arcadeAny, comments] = await Promise.all([getPost(id, user?.id ?? null), getArcadePost(id, user?.id ?? null), getComments(id, user?.id ?? null)]);
  const arcade = post ? null : arcadeAny;

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-16 pt-6">
      <Link href="/lobby" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> The Lobby
      </Link>
      {post ? (
        <PostCard post={post} signedIn={!!user} viewerId={user?.id ?? null} defaultOpen comments={comments} />
      ) : arcade ? (
        <ArcadeCard post={arcade} signedIn={!!user} viewerId={user?.id ?? null} defaultOpen comments={comments} />
      ) : (
        <p className="flex items-center gap-2 rounded-xl border p-6 text-sm text-muted-foreground">
          <Lock className="size-4" /> This post is gone, or it&apos;s on a friends-only profile.
        </p>
      )}
    </main>
  );
}
