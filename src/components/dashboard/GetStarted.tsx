import Link from "next/link";
import { Users, ListOrdered, Shirt, Check } from "lucide-react";
import { JoinCodeForm } from "@/components/hero/JoinCodeForm";
import { Button } from "@/components/ui/button";

const STEPS = [
  { icon: Users, title: "Join or start a guild", body: "A guild is your private league. Grab a friend's invite code or start your own." },
  { icon: ListOrdered, title: "Draft your movies", body: "A live snake draft of this season's releases with your guild." },
  { icon: Shirt, title: "Start your lineup each month", body: "Movies score in their release month. Beat one friend head to head." },
];

/** First-run checklist: 3 clear steps so a brand-new player knows exactly what to do. */
export function GetStarted() {
  return (
    <section className="overflow-hidden rounded-3xl border border-white/10 bg-linear-to-br from-white/[0.04] to-transparent p-6 sm:p-8">
      <p className="text-sm font-medium text-primary">Welcome to FlicksPicks</p>
      <h2 className="mt-1 text-2xl font-black sm:text-3xl">You&apos;re 3 steps from your first matchup</h2>
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full w-[12%] rounded-full bg-primary" />
      </div>
      <ol className="mt-6 grid gap-4 md:grid-cols-3">
        {STEPS.map((s, i) => (
          <li key={s.title} className={`rounded-2xl border p-4 ${i === 0 ? "border-primary/50 bg-primary/10" : "border-white/10"}`}>
            <div className="flex items-center gap-2">
              <span className={`flex size-7 items-center justify-center rounded-full text-xs font-black ${i === 0 ? "bg-primary text-primary-foreground" : "bg-white/10"}`}>
                {i + 1}
              </span>
              <s.icon className="size-4 text-muted-foreground" />
            </div>
            <p className="mt-3 font-bold">{s.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
          </li>
        ))}
      </ol>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <JoinCodeForm />
        <Button asChild>
          <Link href="/guilds/new">Start a guild</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/simulate">Try a practice season</Link>
        </Button>
        <Link href="/how-to-play" className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <Check className="size-4" /> How it works
        </Link>
      </div>
    </section>
  );
}
