import { redirect } from "next/navigation";

/** Old address for the Lobby. */
export default async function PeopleRedirect({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  redirect(q ? `/lobby?q=${encodeURIComponent(q)}` : "/lobby");
}
