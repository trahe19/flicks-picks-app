import Link from "next/link";
import { User } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { TmdbAttribution } from "@/components/layout/TmdbAttribution";
import { createClient } from "@/lib/supabase/server";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  return (
    <div className="flex flex-col min-h-screen bg-background">

      <header className="sticky top-0 z-40 w-full border-b glass">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link href="/" className="flex items-center" aria-label="FlicksPicks home">
            <Logo width={130} priority />
          </Link>
          <div className="flex items-center gap-1 sm:gap-2">
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/news">News</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex">
              <Link href="/about">About</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link href="/how-to-play">How to play</Link>
            </Button>
            {user ? (
              <>
                <Button variant="ghost" size="icon" asChild>
                  <Link href="/profile">
                    <User className="size-4" style={{ color: "var(--neon-cyan)" }} />
                  </Link>
                </Button>
                <Button
                  size="sm"
                  asChild
                  className="cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold"
                >
                  <Link href="/dashboard">Dashboard</Link>
                </Button>
              </>
            ) : (
              <>
                <Button variant="ghost" size="sm" asChild>
                  <Link href="/login">Sign in</Link>
                </Button>
                <Button
                  size="sm"
                  asChild
                  className="cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold"
                >
                  <Link href="/login">Get Started</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      {children}

      <footer className="border-t border-white/8 py-8 text-center text-xs text-muted-foreground space-y-2">
        <Logo width={150} className="mx-auto mb-3 opacity-80" />
        <p className="space-x-4 text-sm">
          <Link href="/news" className="hover:text-foreground">News</Link>
          <Link href="/about" className="hover:text-foreground">About</Link>
          <Link href="/how-to-play" className="hover:text-foreground">How to play</Link>
        </p>
        <p>© {new Date().getFullYear()} Flicks Picks. For entertainment purposes only.</p>
        <p><TmdbAttribution /></p>
        <p className="space-x-3">
          <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
          <Link href="/terms" className="hover:text-foreground">Terms</Link>
        </p>
      </footer>

    </div>
  );
}
