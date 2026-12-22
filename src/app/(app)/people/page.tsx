import { redirect } from "next/navigation";

/** Old address for the Feed. */
export default async function PeopleRedirect({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  redirect(q ? `/feed?q=${encodeURIComponent(q)}` : "/feed");
}
