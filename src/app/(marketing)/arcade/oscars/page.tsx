import { redirect } from "next/navigation";

/** The awards ballot moved to /arcade/ballot; old links land there. */
export default function OldBallotPage() {
  redirect("/arcade/ballot");
}
