import { redirect } from "next/navigation";

// Your guilds live on the dashboard.
export default function GuildsPage() {
  redirect("/dashboard");
}
