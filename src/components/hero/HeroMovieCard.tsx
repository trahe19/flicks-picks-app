"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import type { HeroMovie, HeroMovieDetails } from "@/lib/hero-movies";

type HeroMovieCardProps = {
  movie: HeroMovie;
  featured?: boolean;
  position?: "left" | "right" | "center";
  /** false for the duplicate copy in the scrolling strip: clickable, but skipped by Tab. */
  focusable?: boolean;
};

const CARD_CLASSES = (featured: boolean, active: boolean) =>
  [
    "group relative block aspect-2/3 overflow-hidden rounded-lg border bg-black transition-all duration-500",
    "border-cyan-100/35 shadow-[0_0_22px_rgba(34,211,238,0.28)]",
    featured
      ? "z-30 w-56 scale-110 border-cyan-100/80 shadow-[0_0_45px_rgba(255,255,255,0.35),0_0_70px_rgba(34,211,238,0.45)]"
      : "z-10 w-40 opacity-90 brightness-90 hover:opacity-100 hover:brightness-100 md:w-44",
    "hover:z-40 hover:-translate-y-3 hover:scale-110 focus-visible:z-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300",
    active ? "z-40 -translate-y-3 scale-110 opacity-100 brightness-100" : "",
  ].join(" ");

export function HeroMovieCard({ movie, featured = false, focusable = true }: HeroMovieCardProps) {
  // Touch screens can't hover: first tap shows the stats, second tap opens the page.
  const [active, setActive] = useState(false);

  const poster = (
    <>
      <Image
        src={movie.posterSrc}
        alt={`${movie.title} poster`}
        fill
        priority={featured}
        sizes={featured ? "224px" : "176px"}
        className="object-cover"
      />
      <div className="absolute inset-0 bg-linear-to-t from-black/55 via-black/5 to-transparent" />
      <div className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/35" />
      <div className="pointer-events-none absolute -inset-px rounded-lg opacity-80 shadow-[inset_0_0_18px_rgba(255,255,255,0.35),inset_0_0_32px_rgba(34,211,238,0.25)]" />
    </>
  );

  if (!movie.details) {
    return <article className={CARD_CLASSES(featured, false)}>{poster}</article>;
  }

  return (
    <Link
      href={movie.details.href}
      aria-label={`${movie.title}: view movie details`}
      tabIndex={focusable ? undefined : -1}
      data-active={active || undefined}
      className={CARD_CLASSES(featured, active)}
      onClick={(e) => {
        const noHover = window.matchMedia("(hover: none)").matches;
        if (noHover && !active) {
          e.preventDefault();
          setActive(true);
        }
      }}
      onBlur={() => setActive(false)}
    >
      {poster}
      <HoverStats title={movie.title} details={movie.details} visible={active} />
    </Link>
  );
}

function formatDate(iso: string | null): string | null {
  if (!iso) return null;
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatRuntime(minutes: number | null): string | null {
  if (!minutes) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

function HoverStats({
  title,
  details,
  visible,
}: {
  title: string;
  details: HeroMovieDetails;
  visible: boolean;
}) {
  const meta = [formatDate(details.releaseDate), formatRuntime(details.runtimeMinutes)]
    .filter(Boolean)
    .join(" · ");

  return (
    <div
      className={[
        "absolute inset-0 flex flex-col justify-end gap-1.5 p-3 text-left",
        "bg-linear-to-t from-black/95 via-black/80 to-black/30",
        "opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100",
        visible ? "opacity-100" : "",
      ].join(" ")}
    >
      <span className="w-fit rounded-full border border-cyan-300/60 bg-cyan-300/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
        #{details.anticipationRank} Most Anticipated
      </span>
      <p className="text-sm font-bold leading-tight text-white">{title}</p>
      {meta && <p className="text-[11px] text-white/75">{meta}</p>}
      {details.genres.length > 0 && (
        <p className="text-[11px] text-white/60">{details.genres.join(" · ")}</p>
      )}
      {details.topCast.length > 0 && (
        <p className="text-[11px] leading-snug text-white/85">
          <span className="text-white/50">Starring </span>
          {details.topCast.join(", ")}
        </p>
      )}
      <p className="pt-1 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
        View details →
      </p>
    </div>
  );
}
