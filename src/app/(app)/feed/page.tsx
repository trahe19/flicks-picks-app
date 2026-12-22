import { redirect } from "next/navigation";

/** Old address for the Lobby. */
export default function FeedRedirect() {
  redirect("/lobby");
}
