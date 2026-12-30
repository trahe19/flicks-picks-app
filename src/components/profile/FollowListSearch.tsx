"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { FollowButton } from "@/components/ratings/FollowButton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { searchPeople } from "@/utils/people-search";

interface Person {
  id: string;
  name: string;
  username: string | null;
  avatar: string | null;
  iFollow: boolean;
}

/** A followers / following list with search once it's long enough to need it. */
export function FollowListSearch({ people, viewerId, label }: { people: Person[]; viewerId: string | null; label: string }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => searchPeople(people, q), [people, q]);
  return (
    <div className="space-y-3">
      {people.length > 8 && (
        <div className="flex items-center gap-2 rounded-lg border px-3 focus-within:border-primary/60">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`Search ${label}`}
            aria-label={`Search ${label}`}
            autoComplete="off"
            className="h-10 w-full bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
          />
          {q && (
            <button type="button" onClick={() => setQ("")} aria-label="Clear search" className="text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
      )}
      {shown.length ? (
        <ul className="divide-y rounded-xl border">
          {shown.map((p) => (
            <li key={p.id} className="flex items-center gap-3 p-3">
              <Avatar className="size-10">
                <AvatarImage src={p.avatar ?? undefined} className="object-cover" />
                <AvatarFallback className="text-xs">{p.name.slice(0, 2).toUpperCase()}</AvatarFallback>
              </Avatar>
              <Link href={`/u/${p.id}`} className="min-w-0 flex-1 hover:underline">
                <span className="block truncate font-medium">{p.name}</span>
                {p.username && <span className="block truncate text-xs text-muted-foreground">@{p.username}</span>}
              </Link>
              {viewerId && viewerId !== p.id && <FollowButton userId={p.id} following={p.iFollow} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">No one matches &ldquo;{q.trim()}&rdquo;.</p>
      )}
    </div>
  );
}
