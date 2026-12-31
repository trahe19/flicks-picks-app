import type { Metadata } from "next";
import { DailyPage } from "@/components/arcade/daily/DailyPage";
import { ScoringGuide } from "@/components/arcade/ScoringGuide";
import { MovieQuiz } from "@/components/arcade/MovieQuiz";
import { getAllTimePosters } from "@/services/all-time.service";
import { QUIZ_LENGTH, QUIZ_SECONDS } from "@/utils/quiz";

export const metadata: Metadata = { title: "Movie Quiz · Arcade" };
export const revalidate = 3600;

export default async function QuizPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const practice = (await searchParams).mode === "practice";
  const posters = await getAllTimePosters();
  return (
    <DailyPage
      tab="quiz"
      duel="quiz"
      href="/arcade/quiz"
      title="Movie Quiz"
      how={`${QUIZ_LENGTH} questions, ${QUIZ_SECONDS} seconds each. One shot a day, same quiz for everyone.`}
      practiceHow="A new random quiz every time. Practice doesn't count toward your stats or streak."
      practice={practice}
      after={<ScoringGuide game="quiz" />}
    >
      <MovieQuiz key={practice ? "practice" : "daily"} posters={posters} practice={practice} />
    </DailyPage>
  );
}
