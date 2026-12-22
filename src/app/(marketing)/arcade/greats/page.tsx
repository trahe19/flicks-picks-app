import { redirect } from "next/navigation";

/** Old address: All-Time Greats moved to the Movies section. */
export default async function OldGreats({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const p = new URLSearchParams(Object.entries(sp).filter((e): e is [string, string] => !!e[1]));
  redirect(`/greats${p.size ? `?${p}` : ""}`);
}
