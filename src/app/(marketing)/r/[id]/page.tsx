import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getPost } from "@/services/lobby.service";
import { getComments } from "@/services/social.service";
import { PostCard } from "@/components/lobby/PostCard";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).id, null);
  return { title: post ? `${post.user.name} on ${post.movie.title}` : "Post" };
}

/** One rating post with its comments open (where notifications land). */
export default async function PostPage({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const post = await getPost(id, user?.id ?? null);

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 pb-16 pt-6">
      <Link href="/lobby" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ChevronLeft className="size-4" /> The Lobby
      </Link>
      {post ? (
        <PostCard post={post} signedIn={!!user} defaultOpen comments={await getComments(id, user?.id ?? null)} />
      ) : (
        <p className="flex items-center gap-2 rounded-xl border p-6 text-sm text-muted-foreground">
          <Lock className="size-4" /> This post is gone, or it&apos;s on a friends-only profile.
        </p>
      )}
    </main>
  );
}
