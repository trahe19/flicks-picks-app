import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { weeklyAnswers } from "@/services/list-posts.service";
import { listOfTheWeek, templateDef, weeklyHref } from "@/utils/templates";

/** "List of the week": one prompt everyone answers, so the Lobby fills with takes to argue about. */
export async function WeeklyPrompt({ compact }: { compact?: boolean }) {
  const w = listOfTheWeek();
  const def = templateDef(w.template)!;
  const { count, avatars } = await weeklyAnswers(w.title, w.since).catch(() => ({ count: 0, avatars: [] as Array<string | null> }));
  return (
    <Link
      href={weeklyHref(w)}
      className="group relative block overflow-hidden rounded-2xl p-4 text-white ring-1 ring-white/10 transition hover:-translate-y-0.5"
      style={{ background: `linear-gradient(120deg, ${def.rows[0].color}33, #0a0a0a 55%), #0a0a0a` }}
    >
      <span className="absolute inset-y-0 right-0 flex w-24 flex-col gap-1 p-3 opacity-80">
        {def.rows.slice(0, 6).map((r) => (
          <span key={r.label} className="flex-1 rounded" style={{ background: `${r.color}55` }} />
        ))}
      </span>
      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.25em]" style={{ color: def.rows[0].color }}>
        <CalendarDays className="size-3.5" /> List of the week
      </p>
      <p className={compact ? "mt-1 pr-24 text-lg font-semibold leading-tight" : "mt-1 pr-24 font-[family-name:var(--font-display)] text-2xl font-semibold leading-tight"}>{w.title}</p>
      <div className="mt-3 flex items-center gap-3 pr-24">
        <span className="rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-neutral-950 group-hover:bg-white/90">Make yours</span>
        <span className="flex items-center gap-2 text-xs text-white/70">
          {avatars.length > 0 && (
            <span className="flex -space-x-2">
              {avatars.map((a, i) =>
                a ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={i} src={a} alt="" className="size-6 rounded-full object-cover ring-2 ring-neutral-950" />
                ) : (
                  <span key={i} className="size-6 rounded-full bg-white/20 ring-2 ring-neutral-950" />
                ),
              )}
            </span>
          )}
          {count ? `${count} ${count === 1 ? "take" : "takes"} so far` : "Be the first this week"}
        </span>
      </div>
    </Link>
  );
}
