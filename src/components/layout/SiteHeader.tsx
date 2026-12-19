import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SiteNav, type NavItem } from "@/components/layout/SiteNav";
import { createClient } from "@/lib/supabase/server";
import { GlobalSearch } from "@/components/search/GlobalSearch";

/** One header for the whole site. Signed in: your guilds front and center. Signed out: learn + sign in. */
export async function SiteHeader() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let name = "";
  let avatar: string | null = null;
  if (user) {
    const { data } = await supabase.from("profiles").select("display_name, avatar_url").eq("id", user.id).maybeSingle();
    name = data?.display_name ?? user.email ?? "";
    avatar = data?.avatar_url ?? null;
  }

  const items: NavItem[] = user
    ? [
        { href: "/dashboard", label: "My Guilds" },
        { href: "/arcade", label: "Arcade" },
        { href: "/top", label: "Top Rated" },
        { href: "/people", label: "Friends" },
        { href: "/news", label: "News" },
        { href: "/how-to-play", label: "How to Play" },
      ]
    : [
        { href: "/arcade", label: "Arcade" },
        { href: "/top", label: "Top Rated" },
        { href: "/news", label: "News" },
        { href: "/about", label: "About" },
        { href: "/how-to-play", label: "How to Play" },
      ];

  const initials = name.split(" ").map((n) => n[0] ?? "").join("").slice(0, 2).toUpperCase() || "?";

  return (
    <header className="sticky top-0 z-40 w-full border-b glass">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-2 px-4 sm:gap-4 sm:px-6">
        <Link href={user ? "/dashboard" : "/"} className="mr-1 flex shrink-0 items-center sm:mr-3" aria-label="FlicksPicks home">
          <Logo width={120} priority />
        </Link>
        <SiteNav items={items} />
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <GlobalSearch />
          {user ? (
            <Link href="/profile" aria-label="Your profile" className="rounded-full ring-offset-background transition hover:ring-2 hover:ring-primary/60">
              <Avatar className="size-8">
                <AvatarImage src={avatar ?? undefined} />
                <AvatarFallback className="text-xs">{initials}</AvatarFallback>
              </Avatar>
            </Link>
          ) : (
            <Button size="sm" asChild className="cinematic-glow bg-linear-to-r from-[oklch(0.55_0.24_252)] to-[oklch(0.82_0.18_200)] text-[oklch(0.06_0_0)] border-transparent font-semibold">
              <Link href="/login">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
