import Image from "next/image";
import { User } from "lucide-react";
import type { CastMember } from "@/services/movie-detail.service";

export function MovieCastGrid({ cast }: { cast: CastMember[] }) {
  if (cast.length === 0) return null;

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">Cast</h2>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {cast.map((person) => (
          <li key={`${person.name}-${person.character}`} className="flex items-center gap-3">
            <div className="relative size-14 shrink-0 overflow-hidden rounded-full border border-white/15 bg-white/5">
              {person.photoUrl ? (
                <Image src={person.photoUrl} alt={person.name} fill sizes="56px" className="object-cover" />
              ) : (
                <User className="absolute inset-0 m-auto size-6 text-white/40" />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{person.name}</p>
              {person.character && (
                <p className="truncate text-xs text-muted-foreground">{person.character}</p>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
