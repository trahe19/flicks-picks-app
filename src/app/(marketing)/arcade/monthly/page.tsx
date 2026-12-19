import { redirect } from "next/navigation";
import { openMonth } from "@/utils/challenge";

/** /arcade/monthly → the month you can still enter. */
export default function MonthlyChallengeIndex() {
  redirect(`/arcade/monthly/${openMonth()}`);
}
