"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Search, X } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { FollowButton } from "@/components/ratings/FollowButton";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { welcomeTopFourAction } from "@/app/actions/library";
import type { PersonCard } from "@/services/ratings.service";
import { cn } from "@/lib/utils";
import { AboutYouStep } from "@/components/welcome/AboutYouStep";

type Hit = { id: string; title: string; poster_url: string | null; release_date: string | null; href: string };
const target = (h: Hit): { movieId?: string; tmdbId?: number } => {
  const m = /^\/movies\/([0-9a-f-]{36})/.exec(h.href);
  if (m) return { movieId: m[1] };
  const t = /^\/film\/(\d+)/.exec(h.href);
  return t ? { tmdbId: Number(t[1]) } : {};
};

const STEPS = ["About you", "Your four favorites", "Follow a few people", "Get in a guild"];

export function WelcomeFlow({ next, people }: { next: string; people: PersonCard[] }) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [picks, setPicks] = useState<Hit[]>([]);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [saving, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) return;
    timer.current = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q.trim())}`).then((x) => x.json());
        setHits(((r.movies ?? []) as Hit[]).slice(0, 6));
      } catch {
        setHits([]);
      }
    }, 250);
  }, [q]);

  const finish = () => router.push(next);
  const toFollow = () => {
    if (!picks.length) return setStep(2);
    setErr(null);
    start(async () => {
      const r = await welcomeTopFourAction(picks.map(target));
      if (r.error) return setErr(r.error);
      setStep(2);
    });
  };

  return (
    <main className="mx-auto max-w-2xl space-y-10 py-6">
      <div className="flex items-center justify-between gap-4">
        <ol className="flex gap-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} aria-current={i === step ? "step" : undefined} className={cn("h-1 w-10 rounded-full", i <= step ? "bg-primary" : "bg-white/15")}>
              <span className="sr-only">{s}</span>
            </li>
          ))}
        </ol>
        <button onClick={finish} className="text-sm text-muted-foreground hover:text-foreground">Skip all</button>
      </div>

      {step === 0 && <AboutYouStep onDone={() => setStep(1)} />}

      {step === 1 && (
        <section className="space-y-8">
          <header className="space-y-2">
            <h1 className="text-4xl font-semibold sm:text-5xl">Your four favorites</h1>
            <p className="text-muted-foreground">They go at the top of your profile, so people know your taste at a glance.</p>
          </header>

          <div className="grid grid-cols-4 gap-3">
            {[0, 1, 2, 3].map((i) => {
              const m = picks[i];
              return (
                <div key={i} className="relative aspect-[2/3] overflow-hidden rounded-lg bg-white/5">
                  {m?.poster_url ? (
                    <Image src={m.poster_url} alt={m.title} fill sizes="25vw" className="object-cover" unoptimized />
                  ) : m ? (
                    <span className="flex size-full items-center justify-center p-2 text-center text-xs">{m.title}</span>
                  ) : (
                    <span className="flex size-full items-center justify-center text-2xl text-white/20">{i + 1}</span>
                  )}
                  {m && (
                    <button onClick={() => setPicks(picks.filter((_, j) => j !== i))} aria-label={`Remove ${m.title}`} className="absolute right-1 top-1 rounded-full bg-black/70 p-1 text-white">
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {picks.length < 4 && (
            <div className="space-y-2">
              <label className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a movie" className="w-full rounded-full border bg-background py-2.5 pl-9 pr-4 text-sm" autoFocus />
              </label>
              {q.trim().length >= 2 && hits.length > 0 && (
                <ul className="divide-y divide-white/5">
                  {hits.filter((h) => !picks.some((p) => p.href === h.href)).map((h) => (
                    <li key={h.href}>
                      <button
                        onClick={() => {
                          setPicks([...picks, h].slice(0, 4));
                          setQ("");
                          setHits([]);
                        }}
                        className="flex w-full items-center gap-3 py-2 text-left hover:text-primary"
                      >
                        {h.poster_url ? <Image src={h.poster_url} alt="" width={32} height={48} className="h-12 w-8 shrink-0 rounded object-cover" unoptimized /> : <span className="h-12 w-8 shrink-0 rounded bg-white/5" />}
                        <span className="min-w-0 flex-1 truncate text-sm">{h.title}</span>
                        <span className="text-xs text-muted-foreground">{h.release_date?.slice(0, 4)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {err && <p className="text-sm text-destructive">{err}</p>}
          <div className="flex items-center justify-between">
            <button onClick={() => setStep(2)} className="text-sm text-muted-foreground hover:text-foreground">Skip</button>
            <button onClick={toFollow} disabled={saving} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
              {saving ? "Saving…" : picks.length ? "Continue" : "Continue without"}
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-8">
          <header className="space-y-2">
            <h1 className="text-4xl font-semibold sm:text-5xl">Follow a few people</h1>
            <p className="text-muted-foreground">Their ratings, edits and lists fill your Lobby.</p>
          </header>
          {people.length ? (
            <ul className="divide-y divide-white/5">
              {people.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-3">
                  <Avatar className="size-10">
                    <AvatarImage src={p.avatar_url ?? undefined} className="object-cover" />
                    <AvatarFallback className="text-xs">{p.display_name.slice(0, 2).toUpperCase()}</AvatarFallback>
                  </Avatar>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{p.username ? `@${p.username}` : p.display_name}</p>
                    <p className="text-xs text-muted-foreground">{p.mutuals?.length ? `Followed by ${p.mutuals.slice(0, 2).join(" and ")}` : `${p.ratings} rating${p.ratings === 1 ? "" : "s"}`}</p>
                  </div>
                  <FollowButton userId={p.id} following={false} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">No one to suggest yet. You can find friends any time from the search up top.</p>
          )}
          <div className="flex items-center justify-between">
            <button onClick={() => setStep(3)} className="text-sm text-muted-foreground hover:text-foreground">Skip</button>
            <button onClick={() => setStep(3)} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground">Continue</button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-8">
          <header className="space-y-2">
            <h1 className="text-4xl font-semibold sm:text-5xl">Get in a guild</h1>
            <p className="text-muted-foreground">
              A guild is your fantasy movie league: draft this season&apos;s movies with friends, start your best each month, and take on one of them head to head.
            </p>
          </header>
          <div className="divide-y divide-white/8">
            <div className="space-y-2 py-5">
              <p className="font-medium">Have an invite code?</p>
              <JoinCodeForm />
            </div>
            <div className="flex items-center justify-between gap-4 py-5">
              <div>
                <p className="font-medium">Start your own</p>
                <p className="text-sm text-muted-foreground">Name it, invite friends, pick a draft time.</p>
              </div>
              <Link href="/guilds/new" className="shrink-0 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground">Start a guild</Link>
            </div>
            <div className="flex items-center justify-between gap-4 py-5">
              <div>
                <p className="font-medium">Just want to see how it works?</p>
                <p className="text-sm text-muted-foreground">Play a past season against bots. Draft in a minute, then fast-forward month by month.</p>
              </div>
              <Link href="/simulate" className="shrink-0 rounded-full border border-white/20 px-5 py-2 text-sm font-semibold hover:bg-white/5">Practice season</Link>
            </div>
          </div>
          <div className="flex items-center justify-between">
            <Link href="/arcade/quiz" className="text-sm text-muted-foreground hover:text-foreground">Or play today&apos;s movie quiz</Link>
            <button onClick={finish} className="text-sm text-muted-foreground hover:text-foreground">Maybe later</button>
            <Link href="/arcade/quiz" className="text-sm text-primary hover:underline">Or play today&apos;s quiz</Link>
          </div>
        </section>
      )}
    </main>
  );
}
