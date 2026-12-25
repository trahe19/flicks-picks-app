import type { Metadata } from "next";
import Link from "next/link";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { MovieQuiz } from "@/components/arcade/MovieQuiz";
import { ChallengeButton } from "@/components/duel/ChallengeButton";
import { getAllTimePosters } from "@/services/all-time.service";
import { QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Movie Quiz · Arcade" };
export const revalidate = 3600;

export default async function QuizPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const posters = await getAllTimePosters();
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <ArcadeTabs active="quiz" />
      <header className="space-y-1 text-center">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
          MOVIE <span className="text-primary">QUIZ</span>
        </h1>
        <p className="text-muted-foreground">
          {practice
            ? `A new random quiz every time. Play as many as you like; practice doesn't count toward your stats or streak.`
            : `${QUIZ_LENGTH} questions, ${QUIZ_SECONDS} seconds each. One shot a day, same quiz for everyone, so compare with friends.`}
        </p>
      </header>
      <ScoringGuide game="quiz" />
      <nav className="mx-auto flex w-fit gap-1 rounded-full border p-1 text-sm font-medium">
        {[
          { href: "/arcade/quiz", label: "Daily", on: !practice },
          { href: "/arcade/quiz?mode=practice", label: "Practice", on: practice },
        ].map((t) => (
          <Link key={t.label} href={t.href} className={cn("rounded-full px-4 py-1.5", t.on ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      <MovieQuiz key={practice ? "practice" : "daily"} posters={posters} practice={practice} />
      {practice && (
        <div className="flex justify-center">
          <ChallengeButton game="quiz" />
        </div>
      )}
    </main>
  );
}
