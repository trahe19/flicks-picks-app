import type { Metadata } from "next";
import { ArcadeTabs } from "@/components/arcade/ArcadeTabs";
import { MovieQuiz } from "@/components/arcade/MovieQuiz";
import { getAllTimePosters } from "@/services/all-time.service";
import { QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";

export const metadata: Metadata = { title: "Movie Quiz · Arcade" };
export const revalidate = 3600;

export default async function QuizPage() {
  const posters = await getAllTimePosters();
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <ArcadeTabs active="quiz" />
      <header className="space-y-1 text-center">
        <h1 className="text-4xl font-black tracking-tight sm:text-5xl">
          MOVIE <span className="text-primary">QUIZ</span>
        </h1>
        <p className="text-muted-foreground">{QUIZ_LENGTH} questions a day, {QUIZ_SECONDS} seconds each. Same quiz for everyone, so compare with friends.</p>
      </header>
      <MovieQuiz posters={posters} />
    </main>
  );
}
