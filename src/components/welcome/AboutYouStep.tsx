"use client";

import { useState, useTransition } from "react";
import { cn } from "@/lib/utils";
import { aboutYouAction } from "@/app/actions/about";
import { trackAction } from "@/app/actions/events";

const AGE = [["13-17", "13–17"], ["18-24", "18–24"], ["25-34", "25–34"], ["35-44", "35–44"], ["45-54", "45–54"], ["55+", "55+"], ["na", "Rather not say"]] as const;
const GENDER = [["woman", "Woman"], ["man", "Man"], ["nonbinary", "Non-binary"], ["self", "Something else"], ["na", "Rather not say"]] as const;
const GENRES = ["Action", "Comedy", "Drama", "Horror", "Sci-Fi", "Thriller", "Romance", "Animation", "Documentary", "Fantasy", "Crime", "Indie"];
const THEATER = [["weekly", "Most weeks"], ["monthly", "About monthly"], ["few_year", "A few times a year"], ["rarely", "Rarely"]] as const;
const STREAMING = ["Netflix", "Max", "Disney+", "Prime Video", "Hulu", "Apple TV+", "Peacock", "Paramount+"];
const HEARD = [["friend", "A friend"], ["tiktok", "TikTok"], ["instagram", "Instagram"], ["letterboxd", "Letterboxd"], ["reddit", "Reddit"], ["search", "Search"], ["other", "Other"]] as const;

function Chips({ options, value, onChange, multi = false }: { options: readonly (readonly [string, string])[] | string[]; value: string[]; onChange: (v: string[]) => void; multi?: boolean }) {
  const opts = options.map((o) => (typeof o === "string" ? [o, o] : o)) as [string, string][];
  return (
    <div className="flex flex-wrap gap-2">
      {opts.map(([v, label]) => {
        const on = value.includes(v);
        return (
          <button
            key={v}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(multi ? (on ? value.filter((x) => x !== v) : [...value, v]) : on ? [] : [v])}
            className={cn("rounded-full border px-3 py-1.5 text-sm transition", on ? "border-primary bg-primary/15 text-foreground" : "border-white/15 text-muted-foreground hover:border-white/30")}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** One optional screen: helps us pick better movies for you (and learn who's playing). Anything can be skipped. */
export function AboutYouStep({ onDone }: { onDone: () => void }) {
  const [age, setAge] = useState<string[]>([]);
  const [gender, setGender] = useState<string[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [theater, setTheater] = useState<string[]>([]);
  const [streaming, setStreaming] = useState<string[]>([]);
  const [heard, setHeard] = useState<string[]>([]);
  const [saving, start] = useTransition();

  const save = () =>
    start(async () => {
      await aboutYouAction({ age_range: age[0] ?? null, gender: gender[0] ?? null, fav_genres: genres, theater_freq: theater[0] ?? null, streaming, how_heard: heard[0] ?? null });
      onDone();
    });
  const skip = () => {
    void trackAction("about_you_skipped");
    onDone();
  };

  return (
    <section className="space-y-7">
      <header className="space-y-2">
        <h1 className="text-4xl font-semibold sm:text-5xl">A little about you</h1>
        <p className="text-muted-foreground">So we can pick movies you&apos;ll actually like. All optional, and never shown on your profile.</p>
      </header>
      <Q label="What do you love watching?" hint="Pick a few">
        <Chips options={GENRES} value={genres} onChange={setGenres} multi />
      </Q>
      <Q label="How often do you go to the movies?">
        <Chips options={THEATER} value={theater} onChange={setTheater} />
      </Q>
      <Q label="Where do you stream?" hint="Pick any">
        <Chips options={STREAMING} value={streaming} onChange={setStreaming} multi />
      </Q>
      <Q label="Age">
        <Chips options={AGE} value={age} onChange={setAge} />
      </Q>
      <Q label="Gender">
        <Chips options={GENDER} value={gender} onChange={setGender} />
      </Q>
      <Q label="How did you hear about FlicksPicks?">
        <Chips options={HEARD} value={heard} onChange={setHeard} />
      </Q>
      <div className="flex items-center justify-between">
        <button onClick={skip} className="text-sm text-muted-foreground hover:text-foreground">Skip</button>
        <button onClick={save} disabled={saving} className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-60">
          {saving ? "Saving…" : "Continue"}
        </button>
      </div>
    </section>
  );
}

function Q({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2.5">
      <p className="text-sm font-medium">
        {label} {hint && <span className="font-normal text-muted-foreground">· {hint}</span>}
      </p>
      {children}
    </div>
  );
}
