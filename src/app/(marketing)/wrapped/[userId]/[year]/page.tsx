import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfileById } from "@/services/auth.service";
import { isPremium } from "@/services/premium.service";
import { buildWrapped, isWrappedOut, wrappedReleaseDate, type WrappedPick } from "@/services/wrapped.service";
import { WrappedShare } from "@/components/ratings/WrappedShare";
import { formatScore } from "@/utils/rating";

type Props = { params: Promise<{ userId: string; year: string }>; searchParams: Promise<{ preview?: string }> };

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://flicks-picks-app.vercel.app";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { userId, year } = await params;
  const p = await getProfileById(userId);
  const title = `${p?.display_name ?? "My"} FlicksPicks Wrapped ${year}`;
  const image = `${SITE}/api/wrapped/${userId}/${year}?format=og`;
  return {
    title,
    openGraph: { title, description: "My year in movies, rated 1.0 to 10.0.", images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: "summary_large_image", title, images: [image] },
  };
}

function Slide({ children, tone = "from-[#04111f] to-[#0a2a4a]" }: { children: React.ReactNode; tone?: string }) {
  return (
    <section className={`flex min-h-[85vh] snap-start flex-col items-center justify-center gap-6 rounded-3xl bg-linear-to-br ${tone} px-6 py-16 text-center`}>
      {children}
    </section>
  );
}

function Picks({ items, round }: { items: WrappedPick[]; round?: boolean }) {
  return (
    <ol className="w-full max-w-md space-y-3 text-left">
      {items.map((m, i) => (
        <li key={m.id + i} className="flex items-center gap-4">
          <span className="w-6 text-2xl font-black text-cyan-300">{i + 1}</span>
          {m.image ? (
            <Image src={m.image} alt="" width={48} height={72} className={round ? "size-12 rounded-full object-cover" : "h-18 w-12 rounded object-cover"} unoptimized />
          ) : (
            <span className="h-18 w-12 rounded bg-white/10" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{m.title}</p>
            {m.detail && <p className="truncate text-sm text-white/60">{m.detail}</p>}
          </div>
          <span className="text-xl font-bold tabular-nums text-cyan-300">{formatScore(m.score)}</span>
        </li>
      ))}
    </ol>
  );
}

export default async function WrappedPage({ params, searchParams }: Props) {
  const { userId, year: y } = await params;
  const { preview: previewParam } = await searchParams;
  const year = Number(y);
  if (!Number.isInteger(year) || year < 2025 || year > 2100) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const isAdmin = user ? !!(await getProfileById(user.id))?.is_admin : false;
  // Premium members see their own Wrapped from December 1 (two days early).
  const early = !isWrappedOut(year) && user?.id === userId && new Date().toISOString().slice(0, 10) >= `${year}-12-01` && (await isPremium(user?.id));
  const out = isWrappedOut(year) || early;
  const preview = !out && isAdmin && previewParam !== "0";

  if (!out && !preview) {
    const date = new Date(`${wrappedReleaseDate(year)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">FlicksPicks Wrapped {year}</p>
        <h1 className="mt-3 text-3xl font-semibold">Coming {date}</h1>
        <p className="mt-3 text-muted-foreground">Keep rating movies, performances and directors. Your year in film drops in early December.</p>
      </main>
    );
  }

  const w = await buildWrapped(userId, year, { preview });
  if (!w) notFound();
  const isMe = user?.id === userId;
  const first = w.user.name.split(" ")[0];
  const imageUrl = `/api/wrapped/${userId}/${year}`;
  const pageUrl = `${SITE}/wrapped/${userId}/${year}`;

  if (w.movieCount === 0) {
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-cyan-300">FlicksPicks Wrapped {year}</p>
        <h1 className="mt-3 text-3xl font-semibold">{isMe ? "No ratings this year" : `${first} didn't rate anything this year`}</h1>
        <p className="mt-3 text-muted-foreground">Wrapped is built from your ratings. Rate a few movies and check back next December.</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-2xl snap-y space-y-6 px-4 pb-16 pt-6 text-white">
      {preview && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-center text-sm text-amber-200">
          Admin preview: ratings so far this year. Everyone else sees this on {wrappedReleaseDate(year)}.
        </p>
      )}
      <Slide>
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-cyan-300">FlicksPicks Wrapped {year}</p>
        <h1 className="text-5xl font-semibold leading-tight">{isMe ? "Your" : `${first}'s`} year in film</h1>
        <p className="text-white/70">Scroll down.</p>
      </Slide>

      <Slide tone="from-[#0a2a4a] to-[#0e6e86]">
        <p className="text-lg text-white/70">{isMe ? "You" : first} rated</p>
        <p className="text-8xl font-black text-cyan-300">{w.movieCount}</p>
        <p className="text-2xl font-bold">movies</p>
        <p className="text-white/70">That&apos;s about {w.hours} hours in the dark.</p>
      </Slide>

      {w.topMovies[0] && (
        <Slide tone="from-[#1a1033] to-[#0a2a4a]">
          <p className="text-lg text-white/70">Movie of the year</p>
          {w.topMovies[0].image && (
            <Image src={w.topMovies[0].image} alt="" width={200} height={300} className="h-75 w-50 rounded-xl object-cover shadow-2xl" unoptimized />
          )}
          <p className="text-3xl font-black">{w.topMovies[0].title}</p>
          <p className="text-4xl font-black text-cyan-300">{formatScore(w.topMovies[0].score)}</p>
          {w.topMovies.length > 1 && <Picks items={w.topMovies} />}
        </Slide>
      )}

      {w.topActors.length > 0 && (
        <Slide tone="from-[#3b0d2e] to-[#1a1033]">
          <p className="text-lg text-white/70">Performances that stuck</p>
          <Picks items={w.topActors} round />
        </Slide>
      )}

      {w.topDirectors.length > 0 && (
        <Slide tone="from-[#0d2b1f] to-[#0a2a4a]">
          <p className="text-lg text-white/70">Directors of the year</p>
          <Picks items={w.topDirectors} round />
        </Slide>
      )}

      {(w.topGenre || w.bestMonth) && (
        <Slide tone="from-[#3a2306] to-[#1a1033]">
          {w.topGenre && (
            <>
              <p className="text-lg text-white/70">Your genre</p>
              <p className="text-6xl font-black text-amber-300">{w.topGenre.name}</p>
              <p className="text-white/70">{w.topGenre.count} of your movies</p>
            </>
          )}
          {w.bestMonth && <p className="mt-6 text-white/80">Busiest month: <b>{w.bestMonth.label}</b> ({w.bestMonth.count} ratings)</p>}
        </Slide>
      )}

      <Slide tone="from-[#0a2a4a] to-[#3b0d2e]">
        <p className="text-lg text-white/70">{isMe ? "You are" : `${first} is`}</p>
        <p className="text-5xl font-black text-cyan-300">{w.personality.title}</p>
        <p className="max-w-md text-lg">{w.personality.line}</p>
        <p className="text-white/70">
          Average score <b className="text-white">{formatScore(w.avgScore)}</b>
          {w.siteAvg != null && <> · the crowd gave the same movies <b className="text-white">{formatScore(w.siteAvg)}</b></>}
        </p>
        {w.perfectTens > 0 && <p className="text-white/70">{w.perfectTens} perfect 10{w.perfectTens === 1 ? "" : "s"}</p>}
      </Slide>

      {w.hotTake && (
        <Slide tone="from-[#4a0d0d] to-[#1a1033]">
          <p className="text-lg text-white/70">Hottest take</p>
          {w.hotTake.image && <Image src={w.hotTake.image} alt="" width={140} height={210} className="h-52.5 w-35 rounded-xl object-cover" unoptimized />}
          <p className="text-3xl font-black">{w.hotTake.title}</p>
          <p className="text-xl">
            {isMe ? "You" : first}: <b className="text-cyan-300">{formatScore(w.hotTake.yours)}</b> · Everyone: <b>{formatScore(w.hotTake.site)}</b>
          </p>
        </Slide>
      )}

      {w.league && (
        <Slide tone="from-[#0e6e86] to-[#0a2a4a]">
          <p className="text-lg text-white/70">On the fantasy side</p>
          <p className="text-7xl font-black text-cyan-300">#{w.league.rank}</p>
          <p className="text-xl">of {w.league.of} in {w.league.guild}</p>
          <p className="text-white/70">{w.league.record} so far this season</p>
        </Slide>
      )}

      <Slide tone="from-[#04111f] to-[#0e6e86]">
        <p className="text-lg text-white/70">{isMe ? "Share your Wrapped" : `${first}'s Wrapped`}</p>
        <Image src={imageUrl} alt="Wrapped card" width={270} height={480} className="h-120 w-67.5 rounded-2xl shadow-2xl" unoptimized />
        <WrappedShare imageUrl={imageUrl} pageUrl={pageUrl} title={`My FlicksPicks Wrapped ${year}`} />
        {!isMe && (
          <Link href="/login" className="text-sm text-cyan-300 hover:underline">Make your own on FlicksPicks</Link>
        )}
      </Slide>
    </main>
  );
}
