import Link from "next/link";
import type { RankedPerson } from "@/utils/goat";
import { cn } from "@/lib/utils";

/** All-Time Greats for directors or lead actors: ranked by the combined score of their movies. */
export function AllTimePeople({
  people,
  photos,
  kind,
  blurb,
}: {
  people: RankedPerson[];
  photos: Record<string, { photo: string | null; tmdbId: number }>;
  kind: "director" | "actor";
  /** Short line explaining this list. */
  blurb?: string;
}) {
  const top = people.slice(0, 3);
  const rest = people.slice(3, 50);
  const href = (name: string) => (photos[name] ? `/talent/${photos[name].tmdbId}` : null);

  return (
    <div className="space-y-8">
      <p className="text-center text-sm text-muted-foreground">
        {blurb ?? `Ranked by the combined score of their movies on the All-Time list${kind === "actor" ? " (co-lead roles count 60%)" : ""}.`}
      </p>
      <div className="grid grid-cols-3 items-end gap-4">
        {[top[1], top[0], top[2]].map((p, i) =>
          p ? (
            <Person key={p.name} p={p} rank={i === 1 ? 1 : i === 0 ? 2 : 3} photo={photos[p.name]?.photo ?? null} href={href(p.name)} big={i === 1} />
          ) : (
            <div key={i} />
          ),
        )}
      </div>
      <ol className="divide-y rounded-2xl border">
        {rest.map((p, i) => {
          const link = href(p.name);
          const photo = photos[p.name]?.photo ?? null;
          const row = (
            <>
              <span className="w-7 text-right text-sm font-bold tabular-nums text-muted-foreground">{i + 4}</span>
              <Avatar src={photo} name={p.name} className="size-11" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.movies.length} {p.movies.length === 1 ? "movie" : "movies"} · best: {p.movies[0].title} ({p.movies[0].year})
                </p>
              </div>
              <span className="w-16 text-right text-lg font-black tabular-nums">{p.total}</span>
            </>
          );
          return (
            <li key={p.name}>
              {link ? (
                <Link href={link} className={cn("flex items-center gap-3 px-3 py-2.5 hover:bg-white/[0.03] sm:gap-4 sm:px-4", i + 4 <= 10 && "bg-amber-300/[0.07]")}>{row}</Link>
              ) : (
                <div className={cn("flex items-center gap-3 px-3 py-2.5 sm:gap-4 sm:px-4", i + 4 <= 10 && "bg-amber-300/[0.07]")}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Person({ p, rank, photo, href, big }: { p: RankedPerson; rank: number; photo: string | null; href: string | null; big: boolean }) {
  const body = (
    <div className="text-center">
      <div className="relative mx-auto" style={{ maxWidth: big ? 180 : 140 }}>
        <Avatar src={photo} name={p.name} className={cn("aspect-square w-full ring-2 ring-amber-300/90 shadow-[0_0_30px_rgba(251,191,36,0.3)]")} />
        <span className={cn("absolute -left-1 -top-1 flex size-9 items-center justify-center rounded-full text-sm font-black text-black", big ? "bg-primary" : "bg-muted-foreground")}>
          {rank}
        </span>
      </div>
      <p className="mt-2 text-sm font-bold leading-tight sm:text-base">{p.name}</p>
      <p className="text-xs text-muted-foreground">{p.total} pts · {p.movies.length} movies</p>
    </div>
  );
  return href ? <Link href={href} className="block hover:opacity-90">{body}</Link> : body;
}

function Avatar({ src, name, className }: { src: string | null; name: string; className?: string }) {
  const initials = name.split(" ").map((w) => w[0]).join("").slice(0, 2);
  return (
    <div className={cn("flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/8 text-sm font-semibold text-muted-foreground ring-1 ring-white/10", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={name} loading="lazy" className="size-full object-cover" />
      ) : (
        initials
      )}
    </div>
  );
}
