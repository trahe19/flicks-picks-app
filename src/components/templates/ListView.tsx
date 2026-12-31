import Link from "next/link";
import { cn } from "@/lib/utils";
import { templateDef, type ListPostData, type ListMovie } from "@/utils/templates";

function Poster({ m, className, link = true }: { m: ListMovie; className?: string; link?: boolean }) {
  const img = m.poster ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={m.poster} alt={m.title} title={m.title} loading="lazy" className="size-full object-cover" />
  ) : (
    <span className="flex size-full items-center justify-center p-1 text-center text-[9px] font-medium leading-tight text-white/70">{m.title}</span>
  );
  const cls = cn("block aspect-[2/3] overflow-hidden rounded-md bg-white/5 shadow-md ring-1 ring-black/40", className);
  return link ? (
    <Link href={`/movies/${m.id}`} className={cn(cls, "transition hover:-translate-y-0.5 hover:ring-white/40")}>
      {img}
    </Link>
  ) : (
    <span className={cls}>{img}</span>
  );
}

/**
 * A tier list, top 10 or other template post, drawn clean: the title up top, then the rows of
 * posters (tiers get their colored letter, a top 10 gets big rank numbers).
 */
export function ListView({ data, link = true, compact }: { data: ListPostData; link?: boolean; compact?: boolean }) {
  const def = templateDef(data.template);
  if (!def) return null;
  const accent = def.rows[0].color;
  return (
    <div
      className="overflow-hidden rounded-2xl bg-neutral-950 text-white ring-1 ring-white/10"
      style={{ backgroundImage: `radial-gradient(140% 70% at 0% 0%, ${accent}26, transparent 55%), radial-gradient(120% 80% at 100% 100%, ${def.rows[def.rows.length - 1].color}1f, transparent 60%)` }}
    >
      <div className="px-4 pb-3 pt-4">
        <p className="text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: accent }}>
          {def.name}
        </p>
        <p className="font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight">{data.title}</p>
      </div>

      {def.ranked ? (
        <ol className={cn("grid gap-2 px-4 pb-4", compact ? "grid-cols-5" : "grid-cols-5")}>
          {data.rows[0]?.movies.map((m, i) => (
            <li key={m.id} className="relative">
              <Poster m={m} link={link} />
              <span
                className="absolute -left-1 -top-2 font-[family-name:var(--font-display)] text-3xl font-black leading-none"
                style={{ color: i < 3 ? accent : "#fff", WebkitTextStroke: "1px rgba(0,0,0,.6)", textShadow: "0 2px 8px rgba(0,0,0,.8)" }}
              >
                {i + 1}
              </span>
            </li>
          ))}
        </ol>
      ) : def.rows.length > 2 ? (
        // Tier rows: colored letter, then posters.
        <div className="space-y-1 px-2 pb-3">
          {def.rows.map((r, i) => {
            const movies = data.rows[i]?.movies ?? [];
            return (
              <div key={r.label} className="flex min-h-[4.25rem] items-stretch gap-2 rounded-lg bg-white/[0.03]">
                <span className="flex w-12 shrink-0 items-center justify-center rounded-l-lg font-[family-name:var(--font-display)] text-2xl font-black text-neutral-950" style={{ background: r.color }}>
                  {r.label}
                </span>
                <div className="flex flex-1 flex-wrap items-center gap-1.5 py-1.5 pr-1.5">
                  {movies.length ? movies.map((m) => <Poster key={m.id} m={m} link={link} className="w-11 sm:w-12" />) : <span className="text-xs text-white/25">—</span>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        // One or two labeled groups side by side.
        <div className={cn("grid gap-3 px-4 pb-4", def.rows.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
          {def.rows.map((r, i) => {
            const movies = data.rows[i]?.movies ?? [];
            return (
              <div key={r.label} className="rounded-xl p-2.5" style={{ background: `${r.color}14`, boxShadow: `inset 0 0 0 1px ${r.color}40` }}>
                {/* A single group needs no label: the title says what it is. */}
                {def.rows.length > 1 && (
                  <p className="text-xs font-bold uppercase tracking-wider" style={{ color: r.color }}>
                    {r.label}
                  </p>
                )}
                {r.sub && <p className="text-[10px] text-white/50">{r.sub}</p>}
                <div className={cn("grid gap-1.5", def.rows.length > 1 && "mt-2", def.rows.length === 2 ? "grid-cols-3" : "grid-cols-5 sm:grid-cols-5")}>
                  {movies.map((m) => (
                    <Poster key={m.id} m={m} link={link} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
