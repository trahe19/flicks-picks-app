import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getList } from "@/services/lists.service";
import { MiniPoster } from "@/components/gameplay/MiniPoster";
import { ListAdder, ListRowControls, ListSettings } from "@/components/lists/ListEditor";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const list = /^[0-9a-f-]{36}$/.test(id) ? await getList(id, null) : null;
  return { title: list ? `${list.title} · a list by ${list.owner}` : "List" };
}

export default async function ListPage({ params }: Props) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const list = await getList(id, user?.id ?? null);
  if (!list) notFound();
  const mine = user?.id === list.user_id;
  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 py-8">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">
          A list by{" "}
          <Link href={`/u/${list.user_id}?tab=lists`} className="font-medium text-foreground hover:text-primary">
            {list.owner}
          </Link>
          {!list.is_public && (
            <span className="ml-2 inline-flex items-center gap-1 text-xs">
              <Lock className="size-3" /> Private
            </span>
          )}
        </p>
        <h1 className="text-3xl font-black tracking-tight">{list.title}</h1>
        {list.description && <p className="text-muted-foreground">{list.description}</p>}
        <p className="text-xs text-muted-foreground">{list.count} movie{list.count === 1 ? "" : "s"}</p>
      </header>
      {mine && (
        <div className="space-y-2">
          <ListAdder listId={list.id} />
          <ListSettings list={list} />
        </div>
      )}
      <ol className="space-y-1.5">
        {list.items.map((m, i) => (
          <li key={m.movie_id} className="flex items-center gap-3 rounded-xl bg-muted/30 p-2">
            <span className="w-6 text-right text-sm font-bold tabular-nums text-muted-foreground">{i + 1}</span>
            <MiniPoster src={m.poster_url} title={m.title} className="h-14 w-10 shrink-0" />
            <Link href={`/movies/${m.movie_id}`} className="min-w-0 flex-1 hover:text-primary">
              <span className="block truncate font-medium">{m.title}</span>
              <span className="block text-xs text-muted-foreground">{m.release_date?.slice(0, 4)}</span>
              {m.note && <span className="block text-xs italic text-muted-foreground">{m.note}</span>}
            </Link>
            {mine && <ListRowControls listId={list.id} movieId={m.movie_id} first={i === 0} last={i === list.items.length - 1} />}
          </li>
        ))}
        {list.items.length === 0 && <li className="text-sm text-muted-foreground">{mine ? "Search above to add your first movie." : "Nothing here yet."}</li>}
      </ol>
    </div>
  );
}
