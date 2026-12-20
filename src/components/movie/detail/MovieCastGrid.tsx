import Image from "next/image";
import Link from "next/link";
import { User } from "lucide-react";
import type { CastMember } from "@/services/movie-detail.service";
import type { Cameo } from "@/content/cameos";

export function MovieCastGrid({ cast, cameos = [] }: { cast: CastMember[]; cameos?: Cameo[] }) {
  if (cast.length === 0 && cameos.length === 0) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Cast</h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {cast.map((person) => (
          <li key={`${person.name}-${person.character}`}>
            <Link href={`/talent/${person.tmdbId}`} className="group flex items-center gap-3">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-full border border-white/15 bg-white/5 transition group-hover:border-primary">
              {person.photoUrl ? (
                <Image src={person.photoUrl} alt={person.name} fill sizes="56px" className="object-cover" />
              ) : (
                <User className="absolute inset-0 m-auto size-6 text-white/40" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold group-hover:underline">{person.name}</p>
              {person.character && (
                <p className="truncate text-xs text-muted-foreground">{person.character}</p>
              )}
            </div>
            </Link>
          </li>
        ))}
        {cameos.map((c) => (
          <li key={c.name}>
            <Link href={c.href} className="group flex items-center gap-3">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-black text-primary-foreground ring-2 ring-primary/40">
                {c.name.split(" ").map((w) => w[0]).join("")}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold group-hover:underline">{c.name}</p>
                <p className="truncate text-xs text-muted-foreground">{c.character} · <span className="text-primary">{c.tag}</span></p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
