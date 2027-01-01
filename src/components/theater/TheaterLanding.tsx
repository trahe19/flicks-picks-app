import Link from "next/link";
import Image from "next/image";
import { getUpcomingPosterMovies } from "@/services/movie.service";
import { heroMovies } from "@/lib/hero-movies";
import { currentSeasonYear } from "@/utils/season";
import { OG_SEASONS, LETTER, CELEBRATION } from "@/content/about";
import { theaterFontVars } from "./fonts";
import { TheaterJoinForm } from "./TheaterJoinForm";

/*
 * TEST LOOK — "theater". The goal is to stop looking like a generated template:
 *  - one world (old movie houses: paper, ink, marquee red), no neon, no gradients, no icon grids
 *  - real posters do the visual work; the interface stays quiet around them
 *  - copy written like a person talking; real people and a real scoreboard instead of stock claims
 * Colors live here as constants so the whole look can be swapped or dropped in one place.
 */
const INK = "#1a1512";
const PAPER = "#f3ece0";
const RED = "#a3201a";

interface Poster { id: string; title: string; src: string; href?: string }

async function getPosters(): Promise<Poster[]> {
  try {
    const live = await getUpcomingPosterMovies(14);
    if (live.length >= 6) {
      return live.map((m) => ({ id: m.id, title: m.title, src: m.poster_url!, href: `/movies/${m.id}` }));
    }
  } catch {
    // fall back to bundled artwork
  }
  return heroMovies.slice(0, 8).map((m) => ({ id: m.id, title: m.title, src: m.posterSrc }));
}

const serif = "font-[family-name:var(--font-theater-serif)]";
const marquee = "font-[family-name:var(--font-theater-marquee)] tracking-[0.08em]";

export async function TheaterLanding() {
  const posters = await getPosters();
  const season = currentSeasonYear();
  const og = OG_SEASONS.find((s) => s.year === 2025) ?? OG_SEASONS[OG_SEASONS.length - 1];
  const table = og ? [...og.teams].sort((a, b) => b.final - a.final) : [];
  const wall = posters.slice(0, 5);

  return (
    <div
      className={`${theaterFontVars} relative isolate font-[family-name:var(--font-theater-sans)]`}
      style={{ background: PAPER, color: INK }}
    >
      {/* ── Masthead ─────────────────────────────────────────────── */}
      <div className="border-b" style={{ borderColor: `${INK}26` }}>
        <div className={`${marquee} mx-auto flex max-w-6xl items-center justify-between px-5 py-3 text-sm sm:px-8`}>
          <span>FlicksPicks</span>
          <span className="hidden sm:inline">Season {season} · Drafts open in April</span>
          <span>Est. 2023</span>
        </div>
      </div>

      {/* ── Hero ─────────────────────────────────────────────────── */}
      <section className="mx-auto grid max-w-6xl gap-12 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:pt-20">
        <div>
          <p className={`${marquee} text-base`} style={{ color: RED }}>A fantasy league for movies</p>
          <h1 className={`${serif} mt-4 text-[3.4rem] font-medium leading-[0.95] tracking-[-0.02em] sm:text-7xl lg:text-[5.5rem]`}>
            Draft the summer <em className="font-normal italic">before</em> your friends do.
          </h1>
          <p className="mt-6 max-w-md text-lg leading-relaxed" style={{ color: `${INK}cc` }}>
            Pick this year&apos;s movies with your friends. Win each month on box office and reviews.
            Lose, and the group chat never lets you forget it.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <Link
              href="/login?mode=signup"
              className="px-7 py-3.5 text-base font-semibold text-[#f3ece0] transition hover:opacity-90"
              style={{ background: RED }}
            >
              Start a league, free
            </Link>
            <Link href="/login" className="text-base font-medium underline decoration-1 underline-offset-[6px]">
              Sign in
            </Link>
          </div>
          <div className="mt-10">
            <TheaterJoinForm />
          </div>
        </div>

        {/* Lobby wall: real upcoming posters, pinned slightly off-square like a real corkboard. */}
        <div className="relative mx-auto h-[420px] w-full max-w-[440px] sm:h-[500px]">
          {wall.map((p, i) => {
            const spots = [
              "left-[4%] top-[6%] w-[46%] -rotate-[4deg] z-10",
              "right-[2%] top-0 w-[44%] rotate-[3deg] z-20",
              "left-[24%] top-[34%] w-[50%] rotate-[-1deg] z-30",
              "left-0 bottom-0 w-[38%] rotate-[5deg] z-20",
              "right-[4%] bottom-[2%] w-[38%] -rotate-[3deg] z-10",
            ];
            const card = (
              <div className="aspect-[2/3] overflow-hidden bg-[#1a1512] shadow-[0_18px_40px_-18px_rgba(26,21,18,0.6)] ring-[6px] ring-[#fbf7f0]">
                <Image src={p.src} alt={p.title} width={342} height={513} className="h-full w-full object-cover" priority={i < 3} />
              </div>
            );
            return (
              <div key={p.id} className={`absolute transition hover:z-40 hover:rotate-0 ${spots[i]}`}>
                {p.href ? <Link href={p.href}>{card}</Link> : card}
              </div>
            );
          })}
        </div>
      </section>

      {/* ── Marquee band ─────────────────────────────────────────── */}
      <div className="overflow-hidden py-3 text-[#f3ece0]" style={{ background: INK }}>
        <div className={`${marquee} theater-marquee flex w-max gap-10 whitespace-nowrap text-2xl`}>
          {[0, 1].map((copy) => (
            <span key={copy} aria-hidden={copy === 1} className="flex gap-10">
              <span style={{ color: "#e8b04a" }}>Now booking ·</span>
              {posters.map((p) => <span key={`${copy}-${p.id}`}>{p.title}</span>)}
            </span>
          ))}
        </div>
      </div>

      {/* ── How it works: three ticket stubs ─────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <h2 className={`${serif} max-w-2xl text-4xl font-medium leading-tight sm:text-5xl`}>
          Three steps. One season. Endless bragging rights.
        </h2>
        <ol className="mt-12 grid gap-6 md:grid-cols-3">
          {[
            ["Start a league", "Make a private league and text your friends the invite code. Takes a minute."],
            ["Draft movies", "Take turns picking this year's theatrical releases in a live draft. Sleepers win leagues."],
            ["Win the month", "Face one friend each month. Box office, reviews and awards decide it. Champion crowned at the Oscars."],
          ].map(([title, body], i) => (
            <li key={title} className="theater-ticket relative flex flex-col p-7" style={{ background: "#fbf7f0" }}>
              <span className={`${marquee} text-sm`} style={{ color: RED }}>Admit one · No. {String(i + 1).padStart(2, "0")}</span>
              <h3 className={`${serif} mt-3 text-2xl font-medium`}>{title}</h3>
              <p className="mt-2 leading-relaxed" style={{ color: `${INK}bb` }}>{body}</p>
            </li>
          ))}
        </ol>
        <p className="mt-8 text-sm">
          <Link href="/how-to-play" className="underline underline-offset-4">Read the full rules</Link>
        </p>
      </section>

      {/* ── The original league: real people, real scores ────────── */}
      {og && (
        <section className="border-y" style={{ borderColor: `${INK}26`, background: "#ebe2d2" }}>
          <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1fr] lg:items-start">
            <div>
              <p className={`${marquee} text-base`} style={{ color: RED }}>Where it started</p>
              <h2 className={`${serif} mt-3 text-4xl font-medium leading-tight sm:text-5xl`}>
                Four roommates and a spreadsheet.
              </h2>
              <div className="mt-6 space-y-4 text-lg leading-relaxed" style={{ color: `${INK}cc` }}>
                {LETTER.slice(1).map((line) => <p key={line}>{line}</p>)}
              </div>
              <p className={`${serif} mt-6 text-xl italic`}>Tyler, Grant, Josh &amp; Will</p>
              {CELEBRATION && (
                <figure className="mt-8 max-w-xs -rotate-2 bg-[#fbf7f0] p-3 pb-2 shadow-[0_18px_40px_-20px_rgba(26,21,18,0.55)]">
                  <Image src={CELEBRATION.src} alt={CELEBRATION.alt} width={CELEBRATION.width} height={CELEBRATION.height} className="h-auto w-full" />
                  <figcaption className={`${serif} pt-2 text-center text-sm italic`}>{CELEBRATION.caption}</figcaption>
                </figure>
              )}
            </div>

            {/* The actual 2025 standings from the old sheet. */}
            <div className="bg-[#fbf7f0] p-7 shadow-[0_1px_0_rgba(26,21,18,0.12)]">
              <div className="flex items-baseline justify-between border-b-2 pb-3" style={{ borderColor: INK }}>
                <h3 className={`${serif} text-2xl font-medium`}>{og.year} final standings</h3>
                <span className={`${marquee} text-sm`} style={{ color: RED }}>{og.label}</span>
              </div>
              <ol>
                {table.map((t, i) => (
                  <li key={t.critic} className="flex items-baseline gap-4 border-b py-4" style={{ borderColor: `${INK}1f` }}>
                    <span className={`${marquee} w-6 text-2xl`} style={{ color: i === 0 ? RED : `${INK}66` }}>{i + 1}</span>
                    <div className="flex-1">
                      <p className="font-semibold">{t.critic}{i === 0 && <span className="ml-2 text-sm font-normal italic" style={{ color: RED }}>champion</span>}</p>
                      <p className="text-sm" style={{ color: `${INK}99` }}>
                        {t.picks.slice(0, 3).map((p) => p.movie).join(", ")}…
                      </p>
                    </div>
                    <span className={`${marquee} text-3xl`}>{t.final}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 text-sm italic" style={{ color: `${INK}99` }}>{og.summary}</p>
            </div>
          </div>
        </section>
      )}

      {/* ── Between release days: plain list, no icon grid ───────── */}
      <section className="mx-auto max-w-6xl px-5 py-20 sm:px-8">
        <h2 className={`${serif} max-w-2xl text-4xl font-medium leading-tight sm:text-5xl`}>
          Something to argue about every day.
        </h2>
        <ul className="mt-10 divide-y border-y" style={{ borderColor: `${INK}26` }}>
          {[
            ["Rate everything you watch", "Log movies on a 1–10 scale, pick your Top Four, see what your friends thought.", "/lobby"],
            ["Play the daily games", "A movie quiz and the GOAT Draft. Same puzzle for everyone, new one every day.", "/arcade"],
            ["Settle the all-time debates", "The FlicksPicks 100: the greatest movies, directors and stars, ranked.", "/greats"],
          ].map(([title, body, href]) => (
            <li key={title} style={{ borderColor: `${INK}26` }}>
              <Link href={href} className="group grid gap-2 py-7 sm:grid-cols-[1fr_1.3fr_auto] sm:items-baseline sm:gap-8">
                <h3 className={`${serif} text-2xl font-medium group-hover:italic`}>{title}</h3>
                <p className="leading-relaxed" style={{ color: `${INK}bb` }}>{body}</p>
                <span className="text-sm font-semibold" style={{ color: RED }}>Open →</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Closing call ─────────────────────────────────────────── */}
      <section className="px-5 py-20 text-center text-[#f3ece0] sm:px-8" style={{ background: RED }}>
        <p className={`${marquee} text-base text-[#f3ece0]/80`}>Drafts open in April</p>
        <h2 className={`${serif} mx-auto mt-3 max-w-3xl text-4xl font-medium leading-tight sm:text-6xl`}>
          Your friends are already arguing about movies. Make it official.
        </h2>
        <Link
          href="/login?mode=signup"
          className="mt-10 inline-block bg-[#f3ece0] px-8 py-4 text-base font-semibold transition hover:opacity-90"
          style={{ color: RED }}
        >
          Start a free league
        </Link>
      </section>
    </div>
  );
}
