import type { Metadata } from "next";
import Link from "next/link";
import { Check, Crown } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { isPremium } from "@/services/premium.service";
import { FREE_GUILD_LIMIT, PREMIUM_PERKS } from "@/utils/premium";

export const metadata: Metadata = { title: "Premium" };

const FREE = [
  `${FREE_GUILD_LIMIT} guilds (created or joined)`,
  "Drafts, lineups, the Vault, trades and playoffs",
  "Rate and log movies, watchlist, Top four and Wrapped",
  "The Lobby: post ratings, Studio edits, clips, tier lists and hot takes, and share them anywhere",
  "Every Arcade game, Daily and Practice, plus Box Office Calls and the Awards Ballot",
  "Film of the Day and your cinematic streak",
  "Mock drafts for last season and the upcoming one, projections with the top 3 start-or-sit tips, and the basic trade and draft analyzers",
  "Simulator: replay last season",
];

export default async function PremiumPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const premium = await isPremium(user?.id);
  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <header className="space-y-2 text-center">
        <p className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-3 py-1 text-xs font-bold uppercase tracking-wide text-amber-400">
          <Crown className="size-3.5" /> FlicksPicks Premium
        </p>
        <h1 className="text-3xl font-semibold sm:text-4xl">More guilds. Deeper insight.</h1>
        <p className="text-muted-foreground">Everything you need to play is free. Premium is for the movie nerds who want more.</p>
      </header>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="rounded-2xl border p-5">
          <h2 className="mb-3 text-lg font-bold">Free</h2>
          <ul className="space-y-2 text-sm">
            {FREE.map((f) => (
              <li key={f} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-muted-foreground" /> {f}
              </li>
            ))}
          </ul>
        </section>
        <div className="marquee">
        <section className="rounded-2xl bg-[#1a140c] p-5">
          <h2 className="mb-3 text-lg font-bold text-amber-400">Premium</h2>
          <ul className="space-y-2.5 text-sm">
            {PREMIUM_PERKS.map((p) => (
              <li key={p.title} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-amber-400" />
                <span>
                  <span className="font-semibold">{p.title}.</span> <span className="text-muted-foreground">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5">
            {premium ? (
              <p className="text-sm font-semibold text-amber-400">You&apos;re on Premium. Thanks for supporting FlicksPicks!</p>
            ) : (
              <p className="text-sm text-muted-foreground">
                Checkout is coming soon. Want in early? Send us a note with the Help button.{" "}
                {!user && (
                  <Link href="/login" className="text-primary hover:underline">
                    Sign in
                  </Link>
                )}
              </p>
            )}
          </div>
        </section>
        </div>
      </div>
    </div>
  );
}
