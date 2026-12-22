import Link from "next/link";
import { BookOpen, CalendarClock, FlaskConical, Sprout, Swords, TrendingUp, UserRound } from "lucide-react";
import { SectionLabel } from "@/components/layout/SectionLabel";

const TOOLS = [
  { href: "/projections", icon: TrendingUp, title: "Projections & start/sit", body: "Projected points for upcoming releases and who to start each month." },
  { href: "/mock-draft", icon: Swords, title: "Mock draft", body: "Practice against bots and get a draft grade." },
  { href: "/simulate", icon: FlaskConical, title: "Practice season", body: "Replay last season with friends or bots, month by month." },
  { href: "/talent", icon: UserRound, title: "Actors & directors", body: "Fantasy points and upcoming movies for the top talent." },
  { href: "/following", icon: CalendarClock, title: "Talent you follow", body: "Release dates for the actors and directors you follow." },
  { href: "/indie", icon: Sprout, title: "Indie Spotlight", body: "Small movies and breakout hits. Cheap picks that score." },
  { href: "/how-to-play", icon: BookOpen, title: "How to play", body: "Drafting, lineups, trades and what earns points." },
];

/** Every league-wide fantasy tool. Trades and draft grades live inside each guild. */
export function FantasyTools() {
  return (
    <section className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <SectionLabel>Fantasy tools</SectionLabel>
        <p className="text-xs text-muted-foreground">Trade analyzer and draft grades are inside each guild.</p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {TOOLS.map(({ href, icon: Icon, title, body }) => (
          <Link key={href} href={href} className="group flex items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-white/8 transition hover:ring-primary/50">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold group-hover:underline">{title}</p>
              <p className="text-xs text-muted-foreground">{body}</p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
