import Link from "next/link";
import { TmdbAttribution } from "@/components/layout/TmdbAttribution";

export function SiteFooter() {
  return (
    <footer className="border-t border-white/8 pt-8 pb-24 md:pb-8 text-center text-xs text-muted-foreground space-y-2">
      <p className="space-x-4 text-sm">
        <Link href="/about" className="hover:text-foreground">About</Link>
        <Link href="/how-to-play" className="hover:text-foreground">How to play</Link>
        <Link href="/privacy" className="hover:text-foreground">Privacy</Link>
        <Link href="/terms" className="hover:text-foreground">Terms</Link>
        <Link href="/copyright" className="hover:text-foreground">Copyright</Link>
      </p>
      <p>© {new Date().getFullYear()} Flicks Picks. For entertainment purposes only.</p>
      <p><TmdbAttribution /></p>
    </footer>
  );
}
